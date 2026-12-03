---
name: godot-networking
description: "Implement multiplayer networking including peer-to-peer, client-server, RPC calls, state synchronization, and lobby systems. Use when building multiplayer games, online features, leaderboards, or networked interactions."
triggers:
  - "network"
  - "multiplayer"
  - "online"
  - "rpc"
  - "server"
  - "client"
  - "peer"
  - "lobby"
  - "sync"
  - "multiplayer sync"
---

# Godot Networking

Build multiplayer games with Godot's networking system.

## Network Architecture

### Client-Server Model
```
Server (authoritative)
├── Game state
├── Physics simulation
├── Validation
└── Broadcasts to clients

Client 1 ──→ Server ──→ Client 2
Client 3 ──→ Server ──→ Client 1
```

### Peer-to-Peer (ENet)
```
Host (also a client)
├── Game state authority
├── Accepts connections
└── Relays to other peers

Client connects to Host
All communicate through Host
```

## MultiplayerAPI

### Basic Setup
```gdscript
extends Node

var peer := ENetMultiplayerPeer.new()
const PORT := 9999
const MAX_PLAYERS := 4

func _ready() -> void:
    multiplayer.peer_connected.connect(_on_peer_connected)
    multiplayer.peer_disconnected.connect(_on_peer_disconnected)
    multiplayer.connected_to_server.connect(_on_connected_to_server)
    multiplayer.connection_failed.connect(_on_connection_failed)

# --- Host ---
func host_game() -> void:
    var error := peer.create_server(PORT, MAX_PLAYERS)
    if error != OK:
        push_error("Failed to create server: " + str(error))
        return

    multiplayer.multiplayer_peer = peer
    print("Server started on port %d" % PORT)

# --- Join ---
func join_game(address: String) -> void:
    var error := peer.create_client(address, PORT)
    if error != OK:
        push_error("Failed to connect: " + str(error))
        return

    multiplayer.multiplayer_peer = peer
    print("Connecting to %s:%d" % [address, PORT])

# --- Callbacks ---
func _on_peer_connected(id: int) -> void:
    print("Peer connected: %d" % id)

func _on_peer_disconnected(id: int) -> void:
    print("Peer disconnected: %d" % id)

func _on_connected_to_server() -> void:
    print("Connected to server!")

func _on_connection_failed() -> void:
    print("Connection failed!")
```

### WebSocketMultiplayerPeer

Use WebSocket for web-compatible multiplayer — works through firewalls and proxies.

```gdscript
# Server
func start_ws_server(port: int = 8915) -> void:
    var peer := WebSocketMultiplayerPeer.new()
    peer.create_server(port)
    multiplayer.multiplayer_peer = peer

# Client
func join_ws_server(url: String) -> void:
    var peer := WebSocketMultiplayerPeer.new()
    var err := peer.create_client(url)
    if err != OK:
        push_error("WebSocket connection failed: %d" % err)
        return
    multiplayer.multiplayer_peer = peer
```

> **When to use WebSocket vs ENet:** Use WebSocket when targeting web browsers, or when you need to traverse corporate firewalls. ENet (UDP) is better for latency-sensitive games on desktop/mobile.

### WebRTCMultiplayerPeer

Use WebRTC for peer-to-peer connections with NAT traversal.

```gdscript
# Mesh topology (all peers connect to each other)
func create_webrtc_mesh() -> void:
    var peer := WebRTCMultiplayerPeer.new()
    peer.create_mesh(1)  # 1 = this peer's ID
    multiplayer.multiplayer_peer = peer

# With a signaling server (required for WebRTC):
# 1. Exchange ICE candidates and SDP via your signaling server
# 2. Create WebRTCPeerConnection for each remote peer
# 3. Add connections to the multiplayer peer
```

> **Requirements:** WebRTC needs a STUN server for NAT traversal and optionally a TURN server for relay. You must implement a signaling server (WebSocket or REST) to exchange connection details before peers can connect.

### SteamMultiplayerPeer

Available via the [GodotSteam](https://github.com/GodotSteam/GodotSteam) addon.

```gdscript
# After installing GodotSteam addon:
# 1. Initialize Steam API
# 2. Create a Steam lobby or join one
# 3. Use SteamMultiplayerPeer for Godot's MultiplayerAPI

# Note: SteamMultiplayerPeer integrates with Steam's networking
# - Automatic NAT traversal via Steam relay
# - Lobby system built in
# - Requires Steamworks SDK and GodotSteam addon
```

## RPC (Remote Procedure Calls)

### RPC Syntax
```gdscript
# Define RPC method
@rpc("any_peer", "reliable")
func send_message(message: String) -> void:
    var sender := multiplayer.get_remote_sender_id()
    print("Player %d: %s" % [sender, message])
    # Process message

# Call RPC
@rpc("any_peer", "reliable")
func player_action(action: String) -> void:
    if multiplayer.is_server():
        # Server processes the action
        process_action(multiplayer.get_remote_sender_id(), action)

# Calling RPC
send_message.rpc("Hello everyone!")  # calls on all peers
send_message.rpc_id(1, "Hello host!")  # calls on specific peer
```

### RPC Modes
```
# Authority modes:
"any_peer"     — any peer can call this
"authority"    — only server/host can call

# Transfer modes:
"reliable"     — guaranteed delivery (TCP-like)
"unreliable"   — may be lost (UDP-like, faster)

# Combined:
@rpc("authority", "reliable")    — server sends reliably
@rpc("any_peer", "unreliable")   — anyone sends fast
```

### Common RPC Pattern
```gdscript
# Server-authoritative movement: the server owns and simulates the character.
extends CharacterBody2D

@export var speed := 200.0
@export var controlled_peer_id := 1

var input_direction := Vector2.ZERO
var _input_send_accumulator := 0.0
var _last_input_usec := -1000000
const INPUT_SEND_INTERVAL := 1.0 / 30.0
const MIN_INPUT_INTERVAL_USEC := 16667  # About 60 validated messages/second.

func _physics_process(delta: float) -> void:
    if multiplayer.is_server():
        # Server branch: only validated input received over RPC is applied.
        velocity = input_direction * speed
        move_and_slide()
    elif multiplayer.get_unique_id() == controlled_peer_id:
        # Owning client branch: sample local input and send it to the server.
        _input_send_accumulator += delta
        if _input_send_accumulator >= INPUT_SEND_INTERVAL:
            _input_send_accumulator = 0.0
            var direction := Input.get_vector("move_left", "move_right", "move_up", "move_down")
            send_input.rpc_id(1, direction)

@rpc("any_peer", "unreliable_ordered")
func send_input(direction: Vector2) -> void:
    # Authority check: ignore copies delivered to non-server peers.
    if not multiplayer.is_server():
        return

    # Input validation: only the owning peer may control this character.
    var sender := multiplayer.get_remote_sender_id()
    if sender != controlled_peer_id:
        return

    # Rate-limit input messages before applying them.
    var now := Time.get_ticks_usec()
    if now - _last_input_usec < MIN_INPUT_INTERVAL_USEC:
        return
    _last_input_usec = now

    if not direction.is_finite():
        return

    # Clamp oversized or diagonal input instead of trusting the client.
    input_direction = direction.limit_length(1.0)
```

## MultiplayerSpawner & MultiplayerSynchronizer

### MultiplayerSpawner
```
# Automatically spawns/despawns nodes across peers

MultiplayerSpawner
├── Spawnable Scenes: [player.tscn, enemy.tscn]
└── Spawn Path: /root/Game/Players

# Spawn a player
func spawn_player(id: int) -> void:
    var player := player_scene.instantiate()
    player.name = str(id)
    player.set_multiplayer_authority(id)
    $Players.add_child(player, true)
```

### MultiplayerSynchronizer
```
# Automatically syncs properties across peers

MultiplayerSynchronizer
├── Root Path: .. (parent node)
├── Synced Properties:
│   - position
│   - velocity
│   - health
│   - current_animation
├── Sync Mode: Always (or On Change)
└── Visibility: All Peers (or specific)
```

### Full Player Setup
```gdscript
extends CharacterBody2D

@onready var synchronizer := $MultiplayerSynchronizer
@onready var sprite := $Sprite2D

@export var speed := 200.0

func _ready() -> void:
    # Set authority
    set_multiplayer_authority(name.to_int())

    if is_multiplayer_authority():
        # This is our player
        sprite.modulate = Color.GREEN
    else:
        # Remote player
        sprite.modulate = Color.RED

func _physics_process(delta: float) -> void:
    if not is_multiplayer_authority():
        return

    var direction := Input.get_vector("move_left", "move_right", "move_up", "move_down")
    velocity = direction * speed
    move_and_slide()

    # Synchronizer automatically syncs position and velocity
```

## Lobby System

### Lobby Manager

The server owns registration, readiness, and the start decision. Clients send a display name to the server, the server assigns the canonical peer entry, and lobby snapshots are broadcast back to all peers.

```gdscript
# lobby_manager.gd — Autoload
extends Node

signal lobby_changed(players: Array[Dictionary])
signal player_joined(player_info: Dictionary)
signal player_left(player_id: int)
signal game_starting

const PORT := 9999
const MAX_PLAYERS := 4
const MIN_PLAYERS := 1
const GAME_SCENE := "res://scenes/world/game_level.tscn"

enum LobbyPhase { LOBBY, STARTING }

var players: Dictionary = {}  # { peer_id: { peer_id, name, color, ready } }
var phase: LobbyPhase = LobbyPhase.LOBBY
var _pending_player_name := "Player"

func _ready() -> void:
    multiplayer.peer_connected.connect(_on_peer_connected)
    multiplayer.peer_disconnected.connect(_on_peer_disconnected)
    multiplayer.connected_to_server.connect(_on_connected_to_server)
    multiplayer.connection_failed.connect(_on_connection_failed)

func host_lobby(player_name: String) -> void:
    var peer := ENetMultiplayerPeer.new()
    var error := peer.create_server(PORT, MAX_PLAYERS)
    if error != OK:
        push_error("Failed to create lobby: %d" % error)
        return

    _reset_lobby()
    multiplayer.multiplayer_peer = peer
    _register_local_player(player_name)

func join_lobby(address: String, player_name: String) -> void:
    var peer := ENetMultiplayerPeer.new()
    var error := peer.create_client(address, PORT)
    if error != OK:
        push_error("Failed to connect to lobby: %d" % error)
        return

    _reset_lobby()
    _pending_player_name = player_name
    multiplayer.multiplayer_peer = peer

func _on_connected_to_server() -> void:
    # Registration is client -> server. The server, not the client, assigns peer data.
    register_player.rpc_id(1, {"name": _pending_player_name})

func _on_peer_connected(id: int) -> void:
    if not multiplayer.is_server():
        return
    if phase != LobbyPhase.LOBBY:
        join_rejected.rpc_id(id, "The game has already started.")
        multiplayer.disconnect_peer.call_deferred(id, true)
        return
    _sync_lobby.rpc_id(id, _snapshot())

func _on_peer_disconnected(id: int) -> void:
    if not multiplayer.is_server():
        return
    if players.erase(id):
        player_left.emit(id)
        _broadcast_lobby()

func _on_connection_failed() -> void:
    _reset_lobby()
    push_warning("Connection to the lobby failed.")

@rpc("any_peer", "reliable")
func register_player(player_info: Dictionary) -> void:
    if not multiplayer.is_server() or phase != LobbyPhase.LOBBY:
        return
    var sender := multiplayer.get_remote_sender_id()
    if sender == 0 or players.has(sender):
        return

    var display_name := str(player_info.get("name", "")).strip_edges()
    if display_name.is_empty():
        display_name = "Player %d" % sender
    display_name = display_name.substr(0, 24)

    players[sender] = {
        "peer_id": sender,
        "name": display_name,
        "color": Color.WHITE,
        "ready": false
    }
    player_joined.emit(players[sender])
    _broadcast_lobby()

@rpc("any_peer", "reliable")
func set_ready(ready: bool) -> void:
    if not multiplayer.is_server() or phase != LobbyPhase.LOBBY:
        return
    var sender := multiplayer.get_remote_sender_id()
    if sender == 0:
        sender = multiplayer.get_unique_id()  # local host call
    if not players.has(sender):
        return
    players[sender]["ready"] = ready
    _broadcast_lobby()

@rpc("any_peer", "reliable")
func request_start_game() -> void:
    if not multiplayer.is_server() or not can_start_game():
        return
    _begin_game()

func can_start_game() -> bool:
    if not multiplayer.is_server() or phase != LobbyPhase.LOBBY:
        return false
    if players.size() < MIN_PLAYERS:
        return false
    for player in players.values():
        if not player.ready:
            return false
    return true

func _begin_game() -> void:
    if phase != LobbyPhase.LOBBY:
        return
    phase = LobbyPhase.STARTING
    start_game.rpc()
    game_starting.emit()
    get_tree().change_scene_to_file.call_deferred(GAME_SCENE)

@rpc("authority", "reliable")
func start_game() -> void:
    # The host already changed scene in _begin_game(); this RPC is for clients.
    if multiplayer.is_server():
        return
    phase = LobbyPhase.STARTING
    game_starting.emit()
    get_tree().change_scene_to_file.call_deferred(GAME_SCENE)

@rpc("authority", "reliable")
func _sync_lobby(snapshot: Array[Dictionary]) -> void:
    if multiplayer.is_server():
        return
    players.clear()
    for info in snapshot:
        var id := int(info.get("peer_id", 0))
        if id > 0:
            players[id] = info
    lobby_changed.emit(_snapshot())

@rpc("authority", "reliable")
func join_rejected(reason: String) -> void:
    push_warning(reason)
    _reset_lobby()

func _register_local_player(player_name: String) -> void:
    var id := multiplayer.get_unique_id()
    players[id] = {
        "peer_id": id,
        "name": player_name,
        "color": Color.WHITE,
        "ready": true
    }
    player_joined.emit(players[id])
    _broadcast_lobby()

func _broadcast_lobby() -> void:
    var snapshot := _snapshot()
    lobby_changed.emit(snapshot)
    for id in players:
        if id != multiplayer.get_unique_id():
            _sync_lobby.rpc_id(id, snapshot)

func _snapshot() -> Array[Dictionary]:
    var snapshot: Array[Dictionary] = []
    for id in players:
        snapshot.append(players[id].duplicate())
    return snapshot

func _reset_lobby() -> void:
    players.clear()
    phase = LobbyPhase.LOBBY
    lobby_changed.emit(_snapshot())
```

Typical UI flow:

1. Host calls `host_lobby(name)`; joining clients call `join_lobby(address, name)`.
2. A connected client sends `register_player.rpc_id(1, {"name": name})` through `_on_connected_to_server()`.
3. Ready buttons call `set_ready.rpc_id(1, true/false)` on clients, or `set_ready(value)` on the host.
4. Start calls `request_start_game.rpc_id(1)` on clients, or `request_start_game()` on the host. Only the server can pass `can_start_game()` and broadcast `start_game`.

## State Synchronization

### Manual Sync
```gdscript
# Sync game state manually
extends Node

@rpc("authority", "reliable")
func sync_game_state(state: Dictionary) -> void:
    # Apply state to all nodes
    apply_state(state)

@rpc("authority", "unreliable")
func sync_entity_state(entity_id: String, position: Vector2, velocity: Vector2) -> void:
    var entity := get_node_or_null(entity_id)
    if entity:
        # Interpolate for smooth movement
        entity.target_position = position
        entity.velocity = velocity

# Server sends state periodically
func _on_sync_timer_timeout() -> void:
    if not multiplayer.is_server():
        return

    var state := collect_game_state()
    sync_game_state.rpc(state)

    for entity in get_tree().get_nodes_in_group("synced"):
        sync_entity_state.rpc(
            entity.get_path(),
            entity.global_position,
            entity.velocity
        )
```

### Interpolation
```gdscript
extends CharacterBody2D

var target_position := Vector2.ZERO
var interpolation_speed := 10.0

func _physics_process(delta: float) -> void:
    if not is_multiplayer_authority():
        # Interpolate to target
        global_position = global_position.lerp(target_position, interpolation_speed * delta)
```

## Lag Compensation

### Client-Side Prediction
```gdscript
extends CharacterBody2D

var input_history: Array[Dictionary] = []
var server_position := Vector2.ZERO

func _physics_process(delta: float) -> void:
    if is_multiplayer_authority():
        var direction := Input.get_vector("left", "right", "up", "down")
        velocity = direction * speed
        move_and_slide()

        # Store input for reconciliation
        input_history.append({
            "direction": direction,
            "position": global_position,
            "frame": Engine.get_physics_frames()
        })

@rpc("authority", "reliable")
func reconcile(server_pos: Vector2, server_frame: int) -> void:
    # Find the input that matches the server frame
    var input_index := -1
    for i in input_history.size():
        if input_history[i].frame == server_frame:
            input_index = i
            break

    if input_index < 0:
        return

    # Check if we need correction
    var error := global_position.distance_to(server_pos)
    if error > 5.0:  # threshold
        # Correct position and replay inputs
        global_position = server_pos
        for i in range(input_index + 1, input_history.size()):
            var input := input_history[i]
            velocity = input.direction * speed
            move_and_slide()

    # Clear old history
    input_history = input_history.slice(max(0, input_index - 10))
```

## Network Best Practices

1. **Server-authoritative** — server validates all actions
2. **Use RPC for events** — actions, chat, game events
3. **Use Synchronizer for state** — position, health, animation
4. **Interpolate remote entities** — smooth movement
5. **Validate on server** — prevent cheating
6. **Use unreliable for frequent updates** — position, velocity
7. **Use reliable for important events** — damage, death, score
8. **Minimize bandwidth** — only sync what changes
9. **Test with simulated lag** — add artificial latency
10. **Handle disconnections gracefully** — cleanup, reconnect

## Matchmaking Services

For public multiplayer games, you need a matchmaking service to connect players.

### Custom REST Matchmaker

```gdscript
# Simple REST-based matchmaker
class_name Matchmaker
extends Node

var base_url := "https://your-server.com/api"

func find_match(player_id: String) -> Dictionary:
    var http := HTTPRequest.new()
    add_child(http)
    var url := "%s/match?player=%s" % [base_url, player_id]
    http.request(url)
    var result := await http.request_completed
    # Parse response → get server IP + port
    var body := result[3].get_string_from_ascii()
    var data := JSON.parse_string(body) as Dictionary
    http.queue_free()
    return data  # {"host": "1.2.3.4", "port": 8915}
```

### Third-Party Services

| Service | Type | Features |
|---------|------|----------|
| **Nakama** | Self-hosted / Cloud | Matchmaking, leaderboards, chat, accounts. Godot client SDK available. |
| **Epic Online Services (EOS)** | Free | Lobbies, matchmaking, P2P networking, anti-cheat. Requires Epic account. |
| **PlayFab** | Cloud | Matchmaking, player data, commerce. REST API. |
| **Custom server** | Self-hosted | Full control, custom REST/WebSocket matchmaker + dedicated game server. |

> **Recommendation:** For indie games, start with a simple REST matchmaker + ENet relay server. Graduate to Nakama or EOS when you need scaling features.

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [GDScript Pro](03-gdscript-pro.md)
- [Godot Input System](11-godot-input-system.md)
- [Godot Performance](13-godot-performance.md)
- [Godot Testing](17-godot-testing.md)

## Verification Checklist
- [ ] MultiplayerAPI configured
- [ ] Server/client connection working
- [ ] RPCs defined with correct authority
- [ ] MultiplayerSpawner for dynamic objects
- [ ] MultiplayerSynchronizer for state
- [ ] Lobby system functional
- [ ] Input sent from client, processed on server
- [ ] Server-authoritative RPCs reject calls on non-server peers
- [ ] Server validates sender ownership, finite values, and input magnitude/rate
- [ ] Remote entities interpolated
- [ ] Disconnection handling
- [ ] Chosen correct peer type (ENet, WebSocket, WebRTC) for target platforms
- [ ] WebRTC STUN/TURN configured if using P2P
- [ ] Matchmaking service integrated (if multiplayer is public)
