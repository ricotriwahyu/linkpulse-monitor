# LinkPulse | Network service monitor

Check whether a named TCP service accepts a connection, see how long the connection took, and find outages and recoveries in a rolling history. A Python collector writes a local JSON snapshot. A browser dashboard displays the snapshot without uploading it.

![LinkPulse with simulated service health, check history and recovery events](dashboard.png)

## Try the offline dashboard

Download the ZIP, extract it and open **index.html**. The initial view uses fictional endpoints and simulated measurements. Filter by **Offline**, inspect the failed check, then return to **All services** to compare a slow response with an outage. Hover over a bar for the timestamp and outcome.

## Collect real local measurements

Requires Python 3.11 or newer, standard library only. Run in the repository folder:

```sh
python monitor.py --once
python -m unittest -v
```

The sample configuration checks two loopback services, on ports 8000 and 5432. An offline result is expected when nothing is listening. Click **Import snapshot** and select `snapshot.json`. The dashboard is a point-in-time viewer; reimport after new checks. **Demo** returns to simulated data.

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

`python -m unittest -v` exercises an actual open and closed loopback socket, invalid configuration, history retention and endpoint changes. To test the browser viewer with Node.js:

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node check.cjs
```

The Chromium check verifies filter behavior, import, recovery, a 50% success case, invalid data handling and demo reset. Set `CAPTURE=1` to refresh the screenshot. This is an AI-assisted portfolio lab; the screenshot uses simulated data.
