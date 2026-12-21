# VNexCapital maintenance

`equifolio_ops.py` uses Python's standard library, Docker and curl. It never connects a restore check to the production database.

- `python3 ops/equifolio_ops.py backup`: custom-format PostgreSQL dump, archive listing validation, atomic publish, permissions 0600/0700. Retain 14 days with at least the two newest completed dumps. Failed dumps remove partial files. Failed offsite transfer preserves the local dump.
- `python3 ops/equifolio_ops.py verify`: restore the newest completed dump into a temporary pgvector container with no network or published ports; verify core tables and migration status; remove container and its anonymous volume in cleanup.
- `python3 ops/equifolio_ops.py monitor`: check running containers, page/market HTTP status, free disk, recent backend ERROR count, backup/restore age and external-copy status. Status files contain counts and error categories, never database passwords or exception messages.

Private settings: `~/.config/equifolio/ops.json`. Private status: `~/.local/state/equifolio/operations/{backup,restore,monitor}.json`. Database backups: `~/.local/state/equifolio/backups/automatic/`. These are database backups, not a backup of application credentials; keep a separate recovery plan for credentials.

User timers are installed and enabled on the current machine:

| Timer | Schedule (Asia/Bangkok, UTC+7) |
|---|---|
| equifolio-backup.timer | Daily 03:10, up to 30 seconds jitter |
| equifolio-restore-check.timer | Sunday 03:45, up to 30 seconds jitter |
| equifolio-health-check.timer | Every 5 minutes, up to 30 seconds jitter |

User lingering is enabled, so these run after logout. To inspect:

```bash
systemctl --user list-timers 'equifolio-*' --all
journalctl --user -u equifolio-backup.service -u equifolio-restore-check.service -u equifolio-health-check.service
```

A nonzero health-check exit means a condition needs attention; it does not necessarily mean the website is down. For example, an unconfigured external backup destination deliberately appears as `offsite_backup_not_configured`. The private JSON lists the actual conditions. There are no email/Slack/webhook notifications configured.

## External destination still required

No external destination was provided, and no backup has been sent outside the host. The script supports a configured SSH upload using these optional settings:

```json
{
  "retention_days": 14,
  "ssh_target": "backup-user@your-backup-host",
  "ssh_directory": "/srv/equifolio-backups"
}
```

Keep `ssh_target`/`ssh_directory` null until the owner identifies the destination. Prepare a restricted destination directory and key-based SSH access first. Upload uses batch mode and strict known-host checking; it never disables host verification. No automatic remote retention or remote deletion is performed. Destination access controls and storage encryption must be configured there. S3 or Google Drive require an appropriate uploader and account connection after the owner selects that provider.

For another deployment, copy the three `.service` and `.timer` pairs from `ops/systemd` to `~/.config/systemd/user`, adjust the project path if necessary, run `systemctl --user daemon-reload`, enable the timers, and enable lingering with the system administrator. The database container names are the names in this repository's Compose file.

## All-exchange latest prices and original 267-feature models

Production uses the original T+20/T+60/T+120 267-feature ONNX models. The
completed-session feature feed and the all-exchange price collector have separate
persistent timers, both at :00/:15/:30/:45 in Asia/Ho_Chi_Minh:
`equifolio-vnindex-ultra-refresh.timer` and `equifolio-all-stock-prices.timer`.
The former skips an already published session; the latter refreshes every listed
STOCK/ETF on HOSE, HNX and UPCoM, including intraday observations. On 12 November
2026 it collected all 1,539 symbols. Neither job retrains models or places trades.

Run migration V23 before enabling the all-stock timer. It stores provider-timed
observations independently of DNSE model candles and protects cash VND from the
stock with the same symbol. The market stock-prices API now includes these quotes;
select **Toàn bộ mã** in the market screen to view stocks outside VN100.

Installation, source receipts, validation and rollback are documented in
[the deployment guide](../docs/deployments/vnindex-ultra-267-2026-11-11.md).

## Investment comparison refresh

`equifolio-vn100-sync.timer` and `equifolio-comparison-refresh.timer` run every
fifteen minutes at :00, :15, :30 and :45 (`Asia/Ho_Chi_Minh`), including weekends.
The comparison service requires and waits for a successful VN100 synchronization,
so it reads the refreshed, verified VNINDEX archive. The VN100 service uses
`--refresh`: matching `requested_end` dates must not reuse an earlier fetch from
the same day. Its start-rate allowance accommodates four scheduled runs per hour
and bounded retries. Systemd oneshot services do not overlap with themselves.
If the nmquan comparison source fails, its cached observations remain attributed
to nmquan and the error is recorded in the audit. Fresh validated DNSE candles can
still be collected and imported; DNSE is the only source used for that import.
The comparison job fetches fresh E1VFVN30 and SJC
observations, validates their overlap, and records the latest actual common
session as `asOf`. Requested dates never manufacture observations. Holidays or
upstream delays can legitimately leave the last available session unchanged.

The job keeps source hashes and a receipt under
`ml/data/research/investment_comparison_YYYYMMDD/`, replaces the local public JSON
atomically, and publishes it into the running frontend with a temporary file and
rename. It rejects date regressions. Source or validation failures retain the last
successfully served dataset. No ledger tables or simulation formulas are changed.
New frontend builds include the current local dataset as well. The comparison tab
revalidates on entry, focus, and once per minute while visible.

Install all four VN100/comparison units from `ops/systemd` into `/etc/systemd/system`, then run
`sudo systemctl daemon-reload` and
`sudo systemctl enable --now equifolio-vn100-sync.timer equifolio-comparison-refresh.timer`.
Run a refresh with `sudo systemctl start equifolio-comparison-refresh.service`;
inspect it with `journalctl -u equifolio-comparison-refresh.service` and
`systemctl list-timers equifolio-comparison-refresh.timer`.
Stop automatic publication with
`sudo systemctl disable --now equifolio-comparison-refresh.timer`.

### ETF candlesticks

`ml/sync_etf_candles.py` refreshes real DNSE OHLCV for `E1VFVN30`, `FUEVFVND`
and `FUEVN100`. These funds are outside the VN100 constituent list, so they have
an independent timer rather than depending on the large VN100 archive completing.
The importer validates prices, converts thousand-VND quotes to VND, and upserts
at most 800 daily bars per fund in `market_stock_daily_bars`. It keeps raw data,
source URLs, hashes and quarantine audit in ignored `ml/data/live/etf-candles`.
Missing OHLC is never synthesized from the close.

Install `ops/systemd/equifolio-etf-candles.{service,timer}` in `/etc/systemd/system`,
run `sudo systemctl daemon-reload`, then
`sudo systemctl enable --now equifolio-etf-candles.timer`.
Run immediately with `sudo systemctl start equifolio-etf-candles.service`;
inspect `journalctl -u equifolio-etf-candles.service` and
`systemctl list-timers equifolio-etf-candles.timer`.
A source failure preserves existing bars and is reported in the manifest/journal;
the other valid funds are still processed. The next scheduled run tries again.
