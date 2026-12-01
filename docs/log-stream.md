# Log stream: Kafka, Go and Rust

A local pipeline for learning Kafka. A Go service takes the app's log batches and writes each log line to Kafka. A Rust service reads them back and keeps live counts per page. Everything runs on your laptop: no AWS, no cost. Why it's built this way: [decisions/0014](decisions/0014-local-log-stream.md).

```
Sonic (node index.js)
  -> POST /log          the same log batches the logger service gets
  -> log-gateway (Go)   127.0.0.1:3100, one Kafka record per log line
  -> Kafka              topic sonic-logs, 3 partitions, in Docker on localhost:9092
  -> log-stats (Rust)   consumer group log-stats, 127.0.0.1:3200
  -> GET /stats         requests, errors and slow requests per page
```

Fastify writes two log lines per request: `incoming request` (method and URL) and `request completed` (status and time). The gateway gives both the same record key, `hostname:pid:reqId`. Records with the same key always go to the same partition, and a partition keeps its order, so log-stats sees both lines in order and can pair them.

## You need

- Docker, Go 1.26 or newer, and Node.js 22 with `npm ci` done
- Rust: `brew install rust`. The first `cargo run` compiles librdkafka, Kafka's C client, and takes a few minutes.

## Run it

Four terminals, each from the repository root:

```bash
docker compose up -d                                          # 1. Kafka, then creates the sonic-logs topic
(cd services/log-gateway && go run .)                         # 2. the gateway
(cd services/log-stats && cargo run)                          # 3. the stats service
HOST=127.0.0.1 LOGGER_SERVICE_URL=http://localhost:3100/log node index.js    # 4. the app
```

Then call a few pages and read the counts:

```bash
curl http://localhost:3000/home
curl http://localhost:3000/missing
curl -s http://localhost:3200/stats
```

The app sends its logs about once a second, so within a second or two terminal 3 prints one line per request, for example `p2@14 GET /home -> 200 in 1.3 ms`: partition 2, offset 14. `/stats` shows each page with its request count, errors (status 500 or more), slow requests (500 ms or more), average and maximum time, and a count per status code.

## Things to try

- **Catch up after a break.** Stop log-stats with Ctrl-C, call `/home` a few times, and look at the group:
  ```bash
  docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group log-stats
  ```
  `LAG` is the number of records waiting for the group. Start log-stats again: it carries on from its committed offsets and the lag drops to 0.
- **Replay from the start.** The counts live in memory, so a restart counts from zero. To rebuild them, stop log-stats, rewind the group, and start it again:
  ```bash
  docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group log-stats --reset-offsets --to-earliest --topic sonic-logs --execute
  ```
- **Share the work.** Start a second copy in the same group: `(cd services/log-stats && PORT=3201 cargo run)`. The two split the 3 partitions between them (run `--describe` again), and each one counts only what it reads.
- **Read everything twice.** A different group gets its own copy of every record: `(cd services/log-stats && PORT=3202 KAFKA_GROUP=log-stats-2 cargo run)`.
- **Look at the records** with their keys and partitions:
  ```bash
  docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic sonic-logs --from-beginning --property print.key=true --property print.partition=true
  ```
- **Stop Kafka.** Run `docker compose stop kafka` and call `/home`: the app still answers. The gateway gives up after 1.5 seconds and answers 503, and the app drops that batch, just as it does when the logger service is down. `docker compose start kafka` brings it back. log-stats needs up to a minute to rejoin its group and resume, and Ctrl-C on it gives up after 5 seconds if Kafka doesn't answer.

## Good to know

- Delivery is at least once. If log-stats stops before it commits, the next run reads the last few records again, so a request can be counted twice.
- When a replay or a restart separates a request's two lines, the completion is counted as `unmatched`.
- At most 100 pages are tracked. After that, new paths are counted under `(other)`, so random URLs can't fill the memory.
- Kafka keeps records for 7 days. They survive `docker compose down`, and `docker compose down -v` deletes them.
- Everything listens on 127.0.0.1 only: the app on 3000 (because of `HOST=127.0.0.1`; without it the app listens on all interfaces), the gateway on 3100 (the logger service's port), log-stats on 3200 and Kafka on 9092.
- Settings: the gateway reads `HOST`, `PORT`, `KAFKA_BROKERS` and `KAFKA_TOPIC`. log-stats reads the same, plus `KAFKA_GROUP` (default `log-stats`) and `SLOW_MS` (default 500).

## Tests

```bash
(cd services/log-gateway && go vet ./... && go test ./...)
(cd services/log-stats && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test)
```

Neither needs Kafka. The pre-push hook still runs only `npm test`.

## Stop and clean up

Stop the gateway, log-stats and the app with Ctrl-C, then:

```bash
docker compose down -v                 # removes Kafka and its data
docker image rm apache/kafka:4.4.0     # optional, frees about 700 MB
```
