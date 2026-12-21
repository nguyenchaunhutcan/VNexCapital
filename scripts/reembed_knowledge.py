#!/usr/bin/env python3
"""Backfill Gemini document embeddings without changing document text or ownership.

Default is a preview. --apply sends the saved knowledge text to the configured
Gemini provider, then updates vectors with an optimistic content/metadata guard.
"""
import argparse
import json
import math
from pathlib import Path
import shlex
import subprocess
import time
import urllib.request
import urllib.error
ROOT = Path(__file__).resolve().parents[1]
MODEL = 'gemini-embedding-001'
URL = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':embedContent'


def sql(value):
    return "'" + str(value).replace("'", "''") + "'"


def psql(statement):
    result = subprocess.run(['docker','exec','-i','equifolio-postgres','psql','-X','-U','postgres','-d','equifolio','-v','ON_ERROR_STOP=1','-At'], input=statement, text=True, capture_output=True, check=True)
    return result.stdout.strip()


def key():
    values = {}
    for line in (ROOT / '.env').read_text().splitlines():
        if '=' not in line or line.lstrip().startswith('#'):
            continue
        name, value = line.split('=', 1)
        parsed = shlex.split(value)
        values[name.strip()] = parsed[0] if parsed else ''
    value = values.get('EMBEDDING_API_KEY') or values.get('GEMINI_API_KEY')
    if not value:
        raise RuntimeError('Embedding API key is not configured')
    return value


def embed(text, api_key):
    payload = {'model':'models/'+MODEL,'content':{'parts':[{'text':text}]},'taskType':'RETRIEVAL_DOCUMENT','outputDimensionality':1536}
    for attempt in range(4):
        request = urllib.request.Request(URL, data=json.dumps(payload).encode(), headers={'Content-Type':'application/json','x-goog-api-key':api_key})
        try:
            with urllib.request.urlopen(request,timeout=30) as response:
                vector=json.load(response)['embedding']['values']
            break
        except urllib.error.HTTPError as error:
            if error.code not in (429,500,502,503,504) or attempt == 3:
                raise RuntimeError(f'Embedding provider HTTP {error.code}') from None
            time.sleep(min(8,2 ** attempt))
    if len(vector)!=1536 or any(not math.isfinite(v) for v in vector):
        raise ValueError('Invalid embedding vector')
    norm=math.sqrt(sum(v*v for v in vector))
    if norm<=0:
        raise ValueError('Empty embedding vector')
    return [v/norm for v in vector]


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    rows=json.loads(psql("SELECT coalesce(json_agg(row_to_json(r)),'[]') FROM (SELECT id,content,metadata FROM vector_store WHERE embedding IS NULL OR metadata->>'embeddingModel' IS DISTINCT FROM "+sql(MODEL)+") r;"))
    print(f'Pending chunks: {len(rows)}; model: {MODEL}; dimensions: 1536')
    if not args.apply:
        return
    api_key=key()
    updated=0
    for row in rows:
        meta=row['metadata'] or {}
        text=(meta.get('title','')+'\n'+row['content']).strip()
        vector=embed(text,api_key)
        # Do not overwrite a document that changed while the embedding was generated.
        statement="UPDATE vector_store SET embedding="+sql(json.dumps(vector))+"::vector,metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('embeddingModel',"+sql(MODEL)+"),search_tsv=to_tsvector('simple',unaccent("+sql(text)+")) WHERE id="+sql(row['id'])+"::uuid AND content="+sql(row['content'])+" AND coalesce(metadata,'{}'::jsonb)="+sql(json.dumps(meta,ensure_ascii=False))+"::jsonb RETURNING id;"
        if psql(statement):
            updated+=1
        time.sleep(.1)
    print(f'Embedded {updated}/{len(rows)} chunks; content and owner metadata preserved')
    if updated!=len(rows):
        raise RuntimeError('Some documents changed concurrently; rerun to finish')


if __name__=='__main__':
    main()
