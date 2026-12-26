# LinkPulse | Network service monitor

[![CI](https://github.com/ricotriwahyu/linkpulse-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/ricotriwahyu/linkpulse-monitor/actions/workflows/ci.yml)

Track TCP service availability, inspect connection times and hand failed checks to [Deskflow](https://github.com/ricotriwahyu/deskflow-helpdesk) for incident triage. Use a live loopback dashboard, import a saved snapshot, or try the offline demo.

![LinkPulse with simulated service health, check history and recovery events](dashboard.png)

## Try the offline dashboard

Download the ZIP, extract it and open **index.html**. The initial view uses fictional endpoints and simulated measurements. Filter by **Offline**, inspect the failed check, then return to **All services** to compare a slow response with an outage. Hover over a bar for the timestamp and outcome.

## Live local dashboard

With Python 3.11 or newer, run this from the repository directory:

```sh
python monitor.py --serve --interval 10
```

Visit **http://127.0.0.1:8765/**. The read-only viewer refreshes the last saved results every five seconds. The first round can take a few seconds. `--port` changes the viewer port, not the monitored services. Stop with Ctrl+C. The dashboard serves only its interface and the current snapshot on the loopback address. It does not serve the configuration or project directory. Avoid sensitive names in displayed service labels.

Click a service name to review its sample history, P95 connect time (nearest rank, successful samples only), and a diagnostic suggestion. A timeout and a refused connection have different follow-up steps. Outage age is measured from the first observed failure to the most recent check, not wall-clock time since the page loaded.

## Handoff to Deskflow

1. In **Demo**, select the offline File server to inspect its recent failures.
2. Click **Export outages**. The JSON includes every currently offline endpoint, independent of the display filter. The export contains names, hosts, ports, error types and timestamps. Live exports stop if the server is unavailable or any endpoint's latest check is older than two minutes.
3. Open Deskflow and choose **Import LinkPulse**. Review and confirm to create L1 tickets. Importing the same incident again skips duplicates. A sustained failure keeps its original start time even after more than 60 checks.
4. After recovery, verify the actual service and manually close the incident in Deskflow. The file handoff is one-way; historical imports do not represent current status.

## Collect real local measurements

Requires Python 3.11 or newer, standard library only. Run in the repository folder:

```sh
python monitor.py --once
python -m unittest -v
```

The sample configuration checks two loopback services, on ports 8000 and 5432. An offline result is expected when nothing is listening. Click **Import snapshot** and select `snapshot.json`. Imported data is a point-in-time view; reimport after new checks. **Demo** returns to simulated data. Only the local `--serve` viewer provides **Live** mode.

For periodic monitoring, copy `services.example.json` to `services.json`, specify the services you operate and run:

```sh
python monitor.py --config services.json --interval 30
```

Stop with Ctrl+C. Each item needs a unique name, a host, and an integer port. Checks run sequentially; the interval is the pause between rounds. The collector keeps up to 60 checks per endpoint across restarts. Changes to the name, host or port start a new history. Local configuration and snapshot files are excluded from version control.

## Reading the results

- **Online:** connected in less than 200 ms. **Slow:** connected in at least 200 ms. **Offline:** connection failed. Hostname resolution can contribute to elapsed time.
- The success rate is successful connections divided by recorded attempts, not time-based availability. The chart displays up to 30 of the latest checks. The event log shows the latest eight offline transitions and recoveries for the filtered selection.
- A successful connection does not validate HTTP responses, authentication, DNS correctness or database queries. For an outage, check the local service, its listening address and the network path before drawing conclusions.

## Verification

`python -m unittest -v` exercises an actual open and closed loopback socket, invalid configuration, history retention, endpoint changes, outage continuity and the HTTP file allowlist. To test the browser viewer with Node.js:

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node check.cjs
```

The Chromium check covers filters, detail history, P95, outage export, import, recovery, a 50% success case, invalid data and demo reset. Set `CAPTURE=1` to refresh the screenshot. Set `HANDOFF` to an absolute file path to save the exported demo for Deskflow's browser test. Set `LIVE_URL` to the running local dashboard URL to verify refresh with the example configuration and `--interval 5`. This is an AI-assisted portfolio lab; the screenshot uses simulated data.
