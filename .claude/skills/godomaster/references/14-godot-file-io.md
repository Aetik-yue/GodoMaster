---
name: godot-file-io
description: "Handle file I/O, save/load systems, data serialization, and configuration files. Use when implementing save games, loading data, reading config files, JSON/XML parsing, or file system operations."
triggers:
  - "save"
  - "load"
  - "file"
  - "json"
  - "config"
  - "serialize"
  - "data"
  - "persistence"
  - "save game"
  - "highscore"
---

# Godot File I/O & Data Persistence

Implement save systems, configuration, and data loading.

## File Operations

### Basic File Read/Write
```gdscript
# Write text file
func save_text(path: String, content: String) -> void:
    var file := FileAccess.open(path, FileAccess.WRITE)
    if file:
        file.store_string(content)
        file.close()

# Read text file
func load_text(path: String) -> String:
    if not FileAccess.file_exists(path):
        return ""
    var file := FileAccess.open(path, FileAccess.READ)
    if file:
        var content := file.get_as_text()
        file.close()
        return content
    return ""

# Append to file
func append_text(path: String, content: String) -> void:
    var file := FileAccess.open(path, FileAccess.WRITE_READ)
    if file:
        file.seek_end()
        file.store_string(content + "\n")
        file.close()
```

### Binary File
```gdscript
# Write binary
func save_binary(path: String, data: PackedByteArray) -> void:
    var file := FileAccess.open(path, FileAccess.WRITE)
    if file:
        file.store_buffer(data)
        file.close()

# Read binary
func load_binary(path: String) -> PackedByteArray:
    if not FileAccess.file_exists(path):
        return PackedByteArray()
    var file := FileAccess.open(path, FileAccess.READ)
    if file:
        var data := file.get_buffer(file.get_length())
        file.close()
        return data
    return PackedByteArray()
```

### File System Checks
```gdscript
# Check if file exists
if FileAccess.file_exists("user://save.dat"):
    pass

# Check if directory exists
if DirAccess.dir_exists_absolute("user://saves"):
    pass

# Create directory
DirAccess.make_dir_recursive_absolute("user://saves")

# List files in directory
func list_files(path: String) -> Array[String]:
    var files: Array[String] = []
    var dir := DirAccess.open(path)
    if dir:
        dir.list_dir_begin()
        var file_name := dir.get_next()
        while file_name != "":
            if not dir.current_is_dir():
                files.append(file_name)
            file_name = dir.get_next()
        dir.list_dir_end()
    return files

# Delete file
DirAccess.remove_absolute("user://old_save.dat")

# Copy file
DirAccess.copy_absolute("res://data.csv", "user://data.csv")
```

### Important Paths
```
res:// — project directory (read-only in exported builds)
user:// — user data directory (read/write, persistent)

Windows: %APPDATA%/Godot/app_userdata/[project_name]/
macOS: ~/Library/Application Support/Godot/app_userdata/[project_name]/
Linux: ~/.local/share/godot/app_userdata/[project_name]/
```

## JSON

### Save/Load JSON
```gdscript
# Save JSON. Returns OK only when the data was written successfully.
func save_json(path: String, data: Variant) -> Error:
    var json_string := JSON.stringify(data, "\t")  # pretty print
    if json_string.is_empty():
        push_error("Failed to serialize JSON for: " + path)
        return ERR_INVALID_DATA

    var file := FileAccess.open(path, FileAccess.WRITE)
    if file == null:
        var open_error := FileAccess.get_open_error()
        push_error("Failed to open %s for writing (error %d)" % [path, open_error])
        return open_error

    file.store_string(json_string)
    file.flush()
    var write_error := file.get_error()
    file.close()

    if write_error != OK:
        push_error("Failed to write %s (error %d)" % [path, write_error])
    return write_error

# Load JSON
func load_json(path: String) -> Variant:
    if not FileAccess.file_exists(path):
        return null
    var file := FileAccess.open(path, FileAccess.READ)
    if file:
        var json_string := file.get_as_text()
        file.close()
        var json := JSON.new()
        var error := json.parse(json_string)
        if error == OK:
            return json.data
    return null

# Example usage
func _ready() -> void:
    var save_data := {
        "player": {
            "name": "Hero",
            "level": 5,
            "health": 80,
            "position": {"x": 100, "y": 200}
        },
        "inventory": ["sword", "shield", "potion"],
        "score": 1500
    }
    var save_error := save_json("user://save.json", save_data)
    if save_error == OK:
        var loaded = load_json("user://save.json")
```

### JSON Best Practices
```gdscript
# Validate JSON before using
func safe_load_json(path: String) -> Variant:
    if not FileAccess.file_exists(path):
        push_warning("File not found: " + path)
        return null

    var file := FileAccess.open(path, FileAccess.READ)
    if file == null:
        push_error("Failed to open %s for reading (error %d)" % [path, FileAccess.get_open_error()])
        return null
    var json_string := file.get_as_text()
    file.close()

    var json := JSON.new()
    var error := json.parse(json_string)
    if error != OK:
        push_error("JSON parse error at line %d: %s" % [json.get_error_line(), json.get_error_message()])
        return null

    return json.data
```

## Config File

### ConfigFile Usage
```gdscript
# Save settings
func save_settings() -> void:
    var config := ConfigFile.new()

    config.set_value("video", "fullscreen", true)
    config.set_value("video", "resolution", Vector2i(1920, 1080))
    config.set_value("video", "vsync", true)

    config.set_value("audio", "master_volume", 0.8)
    config.set_value("audio", "music_volume", 0.6)
    config.set_value("audio", "sfx_volume", 1.0)

    config.set_value("controls", "mouse_sensitivity", 0.3)
    config.set_value("controls", "invert_y", false)

    config.save("user://settings.cfg")

# Load settings
func load_settings() -> void:
    var config := ConfigFile.new()
    if config.load("user://settings.cfg") != OK:
        return  # use defaults

    fullscreen = config.get_value("video", "fullscreen", true)
    resolution = config.get_value("video", "resolution", Vector2i(1920, 1080))
    master_volume = config.get_value("audio", "master_volume", 0.8)
    mouse_sensitivity = config.get_value("controls", "mouse_sensitivity", 0.3)
```

## Save Game System

### Complete Save Manager

Combine this with the `save_json()` and `load_json()` helpers above in the same autoload script (or a shared base class).

```gdscript
# save_manager.gd — Autoload singleton
extends Node

const SAVE_VERSION := 2
const MAX_SAVES := 5

# Callables are runtime values, so this table cannot be a const in GDScript.
var migrations := {
    1: _migrate_save_v1_to_v2
}

# A variable makes the directory injectable in tests.
var save_dir := "user://saves/"

signal save_completed(slot: int)
signal load_completed(slot: int)

func _ready() -> void:
    var error := DirAccess.make_dir_recursive_absolute(save_dir)
    if error != OK:
        push_error("Failed to create save directory %s (error %d)" % [save_dir, error])

# --- Save ---
func save_game(slot: int = 0) -> bool:
    if slot < 0 or slot >= MAX_SAVES:
        push_error("Invalid save slot: %d" % slot)
        return false

    var save_data := {
        "version": SAVE_VERSION,
        "timestamp": Time.get_datetime_string_from_system(),
        "playtime": GameManager.playtime,
        "player": get_player_data(),
        "world": get_world_data(),
        "inventory": get_inventory_data(),
        "quests": get_quest_data(),
        "settings": get_settings_data()
    }

    var path := save_dir.path_join("save_%d.json" % slot)
    var error := save_json(path, save_data)
    if error != OK:
        push_error("Failed to save slot %d (error %d)" % [slot, error])
        return false

    save_completed.emit(slot)
    print("Game saved to slot %d" % slot)
    return true

# --- Load ---
func load_game(slot: int = 0) -> bool:
    if slot < 0 or slot >= MAX_SAVES:
        push_error("Invalid save slot: %d" % slot)
        return false

    var path := save_dir.path_join("save_%d.json" % slot)
    var loaded = load_json(path)
    if not loaded is Dictionary:
        push_error("Failed to load save slot %d" % slot)
        return false

    var data: Dictionary = loaded
    var migrated := migrate_save_data(data)
    if migrated.is_empty():
        push_error("Rejected incompatible save slot %d" % slot)
        return false
    if not _validate_save_data(migrated):
        push_error("Save slot %d has invalid data" % slot)
        return false

    # Apply data only after version migration and schema validation succeed.
    apply_player_data(migrated.player)
    apply_world_data(migrated.world)
    apply_inventory_data(migrated.inventory)
    apply_quest_data(migrated.quests)

    load_completed.emit(slot)
    print("Game loaded from slot %d" % slot)
    return true

# Migrate older saves in order. Newer or unknown versions are rejected.
func migrate_save_data(data: Dictionary) -> Dictionary:
    var migrated := data.duplicate(true)
    var raw_version: Variant = migrated.get("version", 0)
    if not raw_version is int:
        push_error("Save version must be an integer")
        return {}

    var version: int = raw_version
    while version < SAVE_VERSION:
        var migration: Variant = migrations.get(version)
        if migration == null:
            push_error("No migration path from save version %d" % version)
            return {}

        var next: Variant = migration.call(migrated)
        if not next is Dictionary:
            push_error("Migration from save version %d failed" % version)
            return {}
        migrated = next

        var next_version: Variant = migrated.get("version", 0)
        if not next_version is int:
            push_error("Migration from save version %d produced an invalid version" % version)
            return {}
        var next_version_int: int = next_version
        if next_version_int <= version:
            push_error("Migration from save version %d did not advance the version" % version)
            return {}
        version = next_version_int

    if version > SAVE_VERSION:
        push_error("Save version %d is newer than supported version %d" % [version, SAVE_VERSION])
        return {}

    migrated["version"] = SAVE_VERSION
    return migrated

func _migrate_save_v1_to_v2(old_data: Dictionary) -> Dictionary:
    var data := old_data.duplicate(true)
    var player: Variant = data.get("player", {})
    if player is Dictionary:
        var player_data: Dictionary = player
        if not player_data.has("experience") and player_data.has("xp"):
            player_data["experience"] = player_data["xp"]
        player_data.erase("xp")
    data["version"] = 2
    return data

func _validate_save_data(data: Dictionary) -> bool:
    for key in ["player", "world", "quests", "settings"]:
        if not (data.get(key) is Dictionary):
            push_error("Save field '%s' must be a Dictionary" % key)
            return false
    if not (data.get("inventory") is Array):
        push_error("Save field 'inventory' must be an Array")
        return false
    return true

# --- Delete ---
func delete_save(slot: int) -> void:
    if slot < 0 or slot >= MAX_SAVES:
        return
    var path := save_dir.path_join("save_%d.json" % slot)
    if FileAccess.file_exists(path):
        var error := DirAccess.remove_absolute(path)
        if error != OK:
            push_error("Failed to delete save slot %d (error %d)" % [slot, error])

# --- List Saves ---
func get_save_info() -> Array[Dictionary]:
    var saves: Array[Dictionary] = []
    for i in MAX_SAVES:
        var path := save_dir.path_join("save_%d.json" % i)
        if FileAccess.file_exists(path):
            var data = load_json(path)
            if data is Dictionary:
                saves.append({
                    "slot": i,
                    "timestamp": data.get("timestamp", ""),
                    "playtime": data.get("playtime", 0)
                })
            else:
                saves.append({"slot": i, "corrupt": true})
        else:
            saves.append({"slot": i, "empty": true})
    return saves

# --- Auto Save ---
func auto_save() -> bool:
    return save_game(0)  # slot 0 = auto save

# --- Data Collection ---
func get_player_data() -> Dictionary:
    var player := get_tree().get_first_node_in_group("player")
    if not player:
        return {}
    return {
        "health": player.health,
        "max_health": player.max_health,
        "position": {"x": player.global_position.x, "y": player.global_position.y},
        "level": player.level,
        "experience": player.experience
    }

func get_world_data() -> Dictionary:
    return {
        "current_level": get_tree().current_scene.scene_file_path,
        "time_of_day": WorldManager.time_of_day,
        "weather": WorldManager.current_weather
    }

func get_inventory_data() -> Array:
    return InventoryManager.get_all_items()

func get_quest_data() -> Dictionary:
    return QuestManager.get_quest_states()

func get_settings_data() -> Dictionary:
    return {
        "master_volume": AudioManager.master_volume,
        "music_volume": AudioManager.music_volume,
        "sfx_volume": AudioManager.sfx_volume
    }

# --- Data Application ---
func apply_player_data(data: Dictionary) -> void:
    var player := get_tree().get_first_node_in_group("player")
    if not player:
        return
    player.health = data.get("health", 100)
    player.max_health = data.get("max_health", 100)
    var pos: Dictionary = data.get("position", {"x": 0, "y": 0})
    player.global_position = Vector2(pos.x, pos.y)
    player.level = data.get("level", 1)
    player.experience = data.get("experience", 0)

func apply_world_data(data: Dictionary) -> void:
    var level_path: String = data.get("current_level", "")
    if level_path and ResourceLoader.exists(level_path):
        get_tree().change_scene_to_file(level_path)

func apply_inventory_data(data: Array) -> void:
    InventoryManager.clear()
    for item in data:
        InventoryManager.add_item(item)

func apply_quest_data(data: Dictionary) -> void:
    QuestManager.set_quest_states(data)
```

### Save Migration Tests (GdUnit4)
```gdscript
# test/unit/test_save_manager.gd
extends GdUnitTestSuite

const SaveManagerScript = preload("res://scripts/core/save_manager.gd")

var manager
var test_dir := ""

func before_test() -> void:
    test_dir = "user://gdunit_save_%d/" % Time.get_ticks_usec()
    assert_int(DirAccess.make_dir_recursive_absolute(test_dir)).is_equal(OK)
    manager = auto_free(SaveManagerScript.new())
    add_child(manager)
    manager.save_dir = test_dir

func after_test() -> void:
    for file_name in DirAccess.get_files_at(test_dir):
        DirAccess.remove_absolute(test_dir.path_join(file_name))
    DirAccess.remove_absolute(test_dir)

func test_save_reports_write_failure() -> void:
    # The parent directory intentionally does not exist.
    var error := manager.save_json(test_dir.path_join("missing/save.json"), {"version": 1})
    assert_int(error).is_not_equal(OK)

func test_rejects_newer_save_version() -> void:
    var newer := {"version": SaveManagerScript.SAVE_VERSION + 1}
    var error := manager.save_json(test_dir.path_join("save_0.json"), newer)
    assert_int(error).is_equal(OK)

    assert_bool(manager.load_game(0)).is_false()

func test_migrates_legacy_save() -> void:
    var legacy := {
        "version": 1,
        "player": {"xp": 25}
    }
    var migrated := manager.migrate_save_data(legacy)

    assert_int(migrated.get("version")).is_equal(SaveManagerScript.SAVE_VERSION)
    assert_int(migrated.player.get("experience")).is_equal(25)
    assert_bool(migrated.player.has("xp")).is_false()
```

## CSV Data Loading

### Game Balance Data
```gdscript
# Load CSV for game balance (enemies, items, etc.)
func load_csv(path: String) -> Array[Dictionary]:
    var result: Array[Dictionary] = []
    var file := FileAccess.open(path, FileAccess.READ)
    if not file:
        return result

    var headers := file.get_csv_line()
    while not file.eof_reached():
        var values := file.get_csv_line()
        if values.size() < 2:
            continue
        var row := {}
        for i in headers.size():
            if i < values.size():
                row[headers[i]] = values[i]
        result.append(row)

    file.close()
    return result

# Example CSV (enemies.csv):
# id,name,health,damage,speed
# 1,Goblin,50,10,150
# 2,Orc,100,25,100
# 3,Dragon,500,50,200

# Usage
var enemies = load_csv("res://data/enemies.csv")
for enemy in enemies:
    print("%s: HP=%s DMG=%s" % [enemy.name, enemy.health, enemy.damage])
```

## Resource-Based Data

### Custom Resource
```gdscript
# item_data.gd
class_name ItemData
extends Resource

@export var id: String
@export var name: String
@export var description: String
@export var icon: Texture2D
@export var max_stack: int = 99
@export var price: int = 0
@export var item_type: ItemType

enum ItemType { CONSUMABLE, WEAPON, ARMOR, MATERIAL }

# enemy_data.gd
class_name EnemyData
extends Resource

@export var id: String
@export var name: String
@export var max_health: int
@export var damage: int
@export var speed: float
@export var loot_table: Array[ItemData]
@export var sprite: Texture2D
```

### Using Resources
```gdscript
# Load resource
var sword_data: ItemData = preload("res://data/items/sword.tres")

# Create in code
var new_item := ItemData.new()
new_item.id = "custom_sword"
new_item.name = "Magic Sword"
new_item.price = 500
new_item.item_type = ItemData.ItemType.WEAPON

# Save resource
ResourceSaver.save(new_item, "user://custom_item.tres")
```

## Encryption

### Encrypted Save Files
```gdscript
const ENCRYPTION_KEY := "my_secret_key_32bytes_long!!!!"  # 32 bytes

func save_encrypted(path: String, data: Dictionary) -> void:
    var json_string := JSON.stringify(data)
    var file := FileAccess.open_encrypted_with_pass(path, FileAccess.WRITE, ENCRYPTION_KEY)
    if file:
        file.store_string(json_string)
        file.close()

func load_encrypted(path: String) -> Dictionary:
    if not FileAccess.file_exists(path):
        return {}
    var file := FileAccess.open_encrypted_with_pass(path, FileAccess.READ, ENCRYPTION_KEY)
    if file:
        var json_string := file.get_as_text()
        file.close()
        var json := JSON.new()
        if json.parse(json_string) == OK:
            return json.data
    return {}
```

## File I/O Best Practices

1. **Always use `user://`** for save files — `res://` is read-only in exports
2. **Check `FileAccess.file_exists()`** before reading
3. **Use JSON for human-readable** data — easy to debug
4. **Use ConfigFile for settings** — built-in key-value store
5. **Use Resources for game data** — type-safe, editor-friendly
6. **Version your save files** — handle migration between versions
7. **Encrypt sensitive saves** — prevent easy cheating
8. **Auto-save periodically** — don't lose player progress
9. **Compress large files** — `FileAccess.open_compressed()`
10. **Handle file errors gracefully** — don't crash on missing files

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Godot Project Setup](01-godot-project-setup.md)
- [Godot Testing](17-godot-testing.md)
- [Godot Architecture & Tooling](18-godot-architecture-tooling.md)

## Verification Checklist
- [ ] Save system creates files in user://
- [ ] Save writes report open/serialize/write failures and do not emit success on failure
- [ ] Load system handles missing/corrupt files
- [ ] JSON parsing with error handling
- [ ] ConfigFile for settings persistence
- [ ] Resources for game data (enemies, items)
- [ ] Auto-save implemented
- [ ] Unknown/newer save versions are rejected before applying data
- [ ] Save version migration covered by tests (if needed)
- [ ] Encryption for anti-cheat (optional)
