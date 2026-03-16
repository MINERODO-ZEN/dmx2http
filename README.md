# dmx-bridge-server

Art-Net to HTTP buffered bridge for GDMX

Listens for Art-Net packets on the local network and re-exposes them as timestamped, frame-accurate HTTP buffers that GMOD Wire entities can poll.

## Requirements

- Node.js 18+
- An Art-Net source broadcasting DMX data

## Setup

```bash
npm install
```

Edit `config.json` to match your environment:

```json
{
    "ArtNetIP":            "127.0.0.1",
    "Port":                8039,
    "BindAddress":         "0.0.0.0",
    "BufferSeconds":       1,
    "MaxCompletedBuffers": 6
}
```

| Key | Description |
|-----|-------------|
| `ArtNetIP` | IP the Art-Net controller binds to (use the NIC facing your Art-Net source) |
| `Port` | HTTP port clients connect to |
| `BindAddress` | IP the HTTP server listens on (`0.0.0.0` = all interfaces) |
| `BufferSeconds` | Duration of each sealed buffer in seconds |
| `MaxCompletedBuffers` | Rolling history window size — does **not** add latency |

## Start

```bash
npm start
```

## API

| Endpoint | Description |
|----------|-------------|
| `GET /` | Latest raw DMX frame snapshot per universe |
| `GET /status` | Server stats and per-universe buffer info |
| `GET /buffer?universe=0&chip=0&after=5` | Fetch next buffer for playback |

**`/buffer` parameters:**

| Param | Default | Description |
|-------|---------|-------------|
| `universe` | `0` | Art-Net universe index |
| `chip` | `1` | `0` = all 512 channels, `1-8` = 64-channel slice |
| `after` | *(unset)* | Return the next buffer after this buffer ID |
