@tool
extends EditorPlugin

const PROTOCOL_VERSION := 1
const DEFAULT_PORT := 9876
const MAX_LINE_BYTES := 2 * 1024 * 1024

var _server: TCPServer
var _clients: Array = []
var _token := ""


func _enter_tree() -> void:
	_token = OS.get_environment("GODOMASTER_EDITOR_BRIDGE_TOKEN")
	_server = TCPServer.new()
	var port := _configured_port()
	var error := _server.listen(port, "127.0.0.1")
	if error != OK:
		push_warning("GodoMaster editor bridge could not listen on 127.0.0.1:%d (error %d)." % [port, error])
		_server = null
		return
	set_process(true)


func _exit_tree() -> void:
	for client in _clients:
		var peer = client.get("peer")
		if peer != null:
			peer.disconnect_from_host()
	_clients.clear()
	if _server != null:
		_server.stop()
		_server = null
	set_process(false)


func _configured_port() -> int:
	var raw := OS.get_environment("GODOMASTER_EDITOR_BRIDGE_PORT")
	if raw.is_valid_int():
		var port := raw.to_int()
		if port > 0 and port <= 65535:
			return port
	return DEFAULT_PORT


func _process(_delta: float) -> void:
	if _server == null:
		return
	while _server.is_connection_available():
		var peer := _server.take_connection()
		if peer != null:
			_clients.append({"peer": peer, "buffer": "", "authenticated": _token == ""})
	for index in range(_clients.size() - 1, -1, -1):
		var client: Dictionary = _clients[index]
		var peer = client.get("peer")
		if peer == null:
			_clients.remove_at(index)
			continue
		peer.poll()
		var status: int = peer.get_status()
		if status == StreamPeerTCP.STATUS_ERROR or status == StreamPeerTCP.STATUS_NONE:
			_clients.remove_at(index)
			continue
		var available: int = peer.get_available_bytes()
		if available <= 0:
			continue
		var packet: Array = peer.get_data(available)
		if int(packet[0]) != OK:
			_clients.remove_at(index)
			continue
		var chunk: PackedByteArray = packet[1]
		client["buffer"] = str(client.get("buffer", "")) + chunk.get_string_from_utf8()
		if str(client["buffer"]).length() > MAX_LINE_BYTES:
			_clients.remove_at(index)
			continue
		while true:
			var buffer := str(client.get("buffer", ""))
			var newline := buffer.find("\n")
			if newline < 0:
				break
			var line := buffer.substr(0, newline)
			client["buffer"] = buffer.substr(newline + 1)
			if not line.strip_edges().is_empty():
				_handle_line(client, line)
		_clients[index] = client


func _handle_line(client: Dictionary, line: String) -> void:
	var parsed = JSON.parse_string(line)
	if not (parsed is Dictionary):
		_send_response(client.get("peer"), "", false, {"code": "INVALID_REQUEST", "message": "Request must be a JSON object."})
		return
	var id := str(parsed.get("id", ""))
	var method := str(parsed.get("method", ""))
	var token := str(parsed.get("token", ""))
	if _token != "" and token != _token:
		_send_response(client.get("peer"), id, false, {"code": "AUTH_FAILED", "message": "The editor bridge token is invalid."})
		return
	var params = parsed.get("params", {})
	if not (params is Dictionary):
		params = {}
	var result := _dispatch(method, params)
	if bool(result.get("ok", false)):
		_send_response(client.get("peer"), id, true, result.get("result", {}))
	else:
		_send_response(client.get("peer"), id, false, result.get("error", {"code": "UNKNOWN_ERROR", "message": "Unknown bridge error."}))


func _send_response(peer, id: String, ok: bool, payload: Dictionary) -> void:
	if peer == null:
		return
	var response := {"id": id, "ok": ok}
	if ok:
		response["result"] = payload
	else:
		response["error"] = payload
	peer.put_data((JSON.stringify(response) + "\n").to_utf8_buffer())


func _ok(result: Dictionary) -> Dictionary:
	return {"ok": true, "result": result}


func _error(code: String, message: String) -> Dictionary:
	return {"ok": false, "error": {"code": code, "message": message}}


func _dispatch(method: String, params: Dictionary) -> Dictionary:
	match method:
		"status":
			return _ok(_status())
		"scene_tree":
			return _scene_tree(params)
		"inspect_node":
			return _inspect_node(params)
		"edit_node":
			return _edit_node(params)
		"ui":
			return _ui(params)
		_:
			return _error("UNKNOWN_METHOD", "Unknown editor bridge method: %s" % method)


func _status() -> Dictionary:
	var editor := get_editor_interface()
	var root := editor.get_edited_scene_root()
	return {
		"connected": true,
		"protocol": PROTOCOL_VERSION,
		"editorVersion": str(Engine.get_version_info().get("string", "")),
		"projectPath": ProjectSettings.globalize_path("res://"),
		"editedScenePath": str(root.scene_file_path) if root != null else "",
		"selectedNodePaths": _selected_paths(root),
		"playing": _is_playing(editor)
	}


func _is_playing(editor) -> bool:
	if editor.has_method("is_playing_scene"):
		return bool(editor.is_playing_scene())
	return false


func _selected_paths(root) -> Array:
	var result: Array = []
	if root == null:
		return result
	var selection = get_editor_interface().get_selection()
	if selection == null:
		return result
	for node in selection.get_selected_nodes():
		result.append(_relative_path(root, node))
	return result


func _scene_root() -> Node:
	return get_editor_interface().get_edited_scene_root()


func _relative_path(root: Node, node: Node) -> String:
	if root == null or node == null:
		return ""
	return str(root.get_path_to(node))


func _find_node(path: String):
	var root := _scene_root()
	if root == null:
		return null
	if path.is_empty() or path == ".":
		return root
	if path.begins_with("/root/"):
		return get_tree().root.get_node_or_null(NodePath(path))
	return root.get_node_or_null(NodePath(path))


func _scene_tree(params: Dictionary) -> Dictionary:
	var root := _scene_root()
	if root == null:
		return _error("NO_SCENE", "No scene is currently open in the editor.")
	var max_depth := clampi(int(params.get("maxDepth", 10)), 1, 64)
	var max_nodes := clampi(int(params.get("maxNodes", 500)), 1, 5000)
	var nodes: Array = []
	var stack: Array = [{"node": root, "depth": 0}]
	var truncated := false
	while not stack.is_empty():
		if nodes.size() >= max_nodes:
			truncated = true
			break
		var item: Dictionary = stack.pop_back()
		var node: Node = item["node"]
		var depth := int(item["depth"])
		nodes.append({
			"path": _relative_path(root, node),
			"name": str(node.name),
			"type": node.get_class(),
			"childCount": node.get_child_count(),
			"depth": depth
		})
		if depth < max_depth:
			var children := node.get_children()
			for child_index in range(children.size() - 1, -1, -1):
				stack.append({"node": children[child_index], "depth": depth + 1})
	return _ok({
		"scenePath": str(root.scene_file_path),
		"rootName": str(root.name),
		"rootType": root.get_class(),
		"nodes": nodes,
		"truncated": truncated,
		"warnings": ["Scene tree is read from the open editor scene; unsaved in-memory changes are included."]
	})


func _inspect_node(params: Dictionary) -> Dictionary:
	var node = _find_node(str(params.get("nodePath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found in the edited scene.")
	var properties: Array = []
	if bool(params.get("includeProperties", true)):
		for property in node.get_property_list():
			var usage := int(property.get("usage", 0))
			if (usage & PROPERTY_USAGE_EDITOR) == 0:
				continue
			var property_name := str(property.get("name", ""))
			properties.append({
				"name": property_name,
				"type": type_string(int(property.get("type", TYPE_NIL))),
				"value": var_to_str(node.get(property_name))
			})
	return _ok({
		"nodePath": _relative_path(_scene_root(), node),
		"name": str(node.name),
		"type": node.get_class(),
		"properties": properties,
		"warnings": ["Property values are serialized with var_to_str; complex objects may need a dedicated resource tool."]
	})


func _property_type(node: Node, property: String) -> int:
	for entry in node.get_property_list():
		if str(entry.get("name", "")) == property:
			return int(entry.get("type", TYPE_NIL))
	return TYPE_NIL


func _coerce_value(node: Node, property: String, value):
	var property_type := _property_type(node, property)
	match property_type:
		TYPE_VECTOR2:
			if value is Dictionary:
				return Vector2(float(value.get("x", 0.0)), float(value.get("y", 0.0)))
			if value is String:
				var parsed = str_to_var(value)
				if parsed is Vector2:
					return parsed
		TYPE_VECTOR3:
			if value is Dictionary:
				return Vector3(float(value.get("x", 0.0)), float(value.get("y", 0.0)), float(value.get("z", 0.0)))
			if value is String:
				var parsed = str_to_var(value)
				if parsed is Vector3:
					return parsed
		TYPE_COLOR:
			if value is Dictionary:
				return Color(float(value.get("r", 0.0)), float(value.get("g", 0.0)), float(value.get("b", 0.0)), float(value.get("a", 1.0)))
			if value is String:
				return Color.from_string(value, Color.WHITE)
		TYPE_NODE_PATH:
			return NodePath(str(value))
		TYPE_INT:
			return int(value)
		TYPE_FLOAT:
			return float(value)
		TYPE_BOOL:
			return bool(value)
		TYPE_STRING:
			return str(value)
		TYPE_STRING_NAME:
			return StringName(str(value))
		_:
			if value is String:
				var parsed = str_to_var(value)
				if parsed != null:
					return parsed
	return value


func _edit_node(params: Dictionary) -> Dictionary:
	var operation := str(params.get("operation", ""))
	match operation:
		"create":
			return _create_node(params)
		"set_property":
			return _set_node_property(params)
		"delete":
			return _delete_node(params)
		"rename":
			return _rename_node(params)
		"reparent":
			return _reparent_node(params)
		"duplicate":
			return _duplicate_node(params)
		_:
			return _error("INVALID_OPERATION", "Unknown node edit operation: %s" % operation)


func _create_node(params: Dictionary) -> Dictionary:
	var root := _scene_root()
	if root == null:
		return _error("NO_SCENE", "No scene is currently open in the editor.")
	var parent = _find_node(str(params.get("parentPath", ".")))
	if parent == null:
		return _error("NODE_NOT_FOUND", "Parent node was not found.")
	var type := str(params.get("type", ""))
	if not ClassDB.class_exists(type):
		return _error("UNKNOWN_NODE_TYPE", "Unknown Godot node type: %s" % type)
	var node = ClassDB.instantiate(type)
	if node == null or not (node is Node):
		return _error("INVALID_NODE_TYPE", "The requested class is not a Node.")
	var node_name := str(params.get("name", type))
	if node_name.is_empty():
		return _error("INVALID_NAME", "Node name cannot be empty.")
	node.name = node_name
	var properties = params.get("properties", {})
	if properties is Dictionary:
		for key in properties.keys():
			node.set(str(key), _coerce_value(node, str(key), properties[key]))
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Create %s" % node_name)
	undo.add_do_method(parent, "add_child", node, true)
	undo.add_do_method(node, "set_owner", root)
	undo.add_undo_method(parent, "remove_child", node)
	undo.commit_action()
	return _ok({
		"operation": "create",
		"nodePath": _relative_path(root, node),
		"createdPath": _relative_path(root, node),
		"warnings": []
	})


func _set_node_property(params: Dictionary) -> Dictionary:
	var node = _find_node(str(params.get("nodePath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found.")
	var property := str(params.get("property", ""))
	if property.is_empty():
		return _error("INVALID_PROPERTY", "Property name cannot be empty.")
	var old_value = node.get(property)
	var new_value = _coerce_value(node, property, params.get("value"))
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Set %s" % property)
	undo.add_do_property(node, property, new_value)
	undo.add_undo_property(node, property, old_value)
	undo.commit_action()
	return _ok({
		"operation": "set_property",
		"nodePath": _relative_path(_scene_root(), node),
		"warnings": []
	})


func _delete_node(params: Dictionary) -> Dictionary:
	var root := _scene_root()
	var node = _find_node(str(params.get("nodePath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found.")
	if node == root:
		return _error("ROOT_DELETE_FORBIDDEN", "The edited scene root cannot be deleted.")
	var parent = node.get_parent()
	if parent == null:
		return _error("INVALID_NODE", "Node has no parent.")
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Delete %s" % str(node.name))
	undo.add_do_method(parent, "remove_child", node)
	undo.add_undo_method(parent, "add_child", node, true)
	undo.add_undo_method(node, "set_owner", root)
	undo.commit_action()
	return _ok({"operation": "delete", "nodePath": _relative_path(root, node), "warnings": []})


func _rename_node(params: Dictionary) -> Dictionary:
	var node = _find_node(str(params.get("nodePath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found.")
	var new_name := str(params.get("name", ""))
	if new_name.is_empty():
		return _error("INVALID_NAME", "Node name cannot be empty.")
	var old_name := str(node.name)
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Rename %s" % old_name)
	undo.add_do_property(node, "name", new_name)
	undo.add_undo_property(node, "name", old_name)
	undo.commit_action()
	return _ok({"operation": "rename", "nodePath": _relative_path(_scene_root(), node), "warnings": []})


func _reparent_node(params: Dictionary) -> Dictionary:
	var node = _find_node(str(params.get("nodePath", ".")))
	var new_parent = _find_node(str(params.get("newParentPath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found.")
	if new_parent == null:
		return _error("NODE_NOT_FOUND", "New parent node was not found.")
	if node == new_parent or node.is_ancestor_of(new_parent):
		return _error("INVALID_REPARENT", "A node cannot be reparented under itself or its descendant.")
	var old_parent = node.get_parent()
	if old_parent == null:
		return _error("INVALID_NODE", "Node has no parent.")
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Reparent %s" % str(node.name))
	undo.add_do_method(node, "reparent", new_parent, true)
	undo.add_undo_method(node, "reparent", old_parent, true)
	undo.commit_action()
	return _ok({"operation": "reparent", "nodePath": _relative_path(_scene_root(), node), "warnings": []})


func _duplicate_node(params: Dictionary) -> Dictionary:
	var root := _scene_root()
	var node = _find_node(str(params.get("nodePath", ".")))
	if node == null:
		return _error("NODE_NOT_FOUND", "Node was not found.")
	var parent = node.get_parent()
	if parent == null:
		return _error("INVALID_NODE", "Node has no parent.")
	var copy = node.duplicate()
	if copy == null or not (copy is Node):
		return _error("DUPLICATE_FAILED", "Node could not be duplicated.")
	var copy_name := str(params.get("name", ""))
	if not copy_name.is_empty():
		copy.name = copy_name
	var undo := get_undo_redo()
	undo.create_action("GodoMaster: Duplicate %s" % str(node.name))
	undo.add_do_method(parent, "add_child", copy, true)
	undo.add_do_method(copy, "set_owner", root)
	undo.add_undo_method(parent, "remove_child", copy)
	undo.commit_action()
	return _ok({"operation": "duplicate", "nodePath": _relative_path(root, copy), "createdPath": _relative_path(root, copy), "warnings": []})


func _ui(params: Dictionary) -> Dictionary:
	var operation := str(params.get("operation", ""))
	var editor := get_editor_interface()
	match operation:
		"open_scene":
			var scene_path := str(params.get("scenePath", ""))
			if not scene_path.begins_with("res://"):
				return _error("INVALID_PATH", "scenePath must start with res://.")
			editor.open_scene_from_path(scene_path)
			return _ok({"operation": operation, "applied": true, "message": "Scene opened."})
		"select_node":
			var node = _find_node(str(params.get("nodePath", ".")))
			if node == null:
				return _error("NODE_NOT_FOUND", "Node was not found.")
			var selection = editor.get_selection()
			selection.clear()
			selection.add_node(node)
			return _ok({"operation": operation, "applied": true, "message": "Node selected in the editor."})
		"save_scene":
			var save_error := editor.save_scene()
			if save_error != OK:
				return _error("SAVE_SCENE_FAILED", "Godot could not save the scene (error %d)." % save_error)
			return _ok({"operation": operation, "applied": true, "message": "Scene saved."})
		"play_scene":
			if not editor.has_method("play_current_scene"):
				return _error("UNSUPPORTED", "This Godot version does not expose play_current_scene.")
			editor.play_current_scene()
			return _ok({"operation": operation, "applied": true, "message": "Current scene playback requested."})
		"stop_scene":
			if not editor.has_method("stop_playing_scene"):
				return _error("UNSUPPORTED", "This Godot version does not expose stop_playing_scene.")
			editor.stop_playing_scene()
			return _ok({"operation": operation, "applied": true, "message": "Scene playback stop requested."})
		_:
			return _error("INVALID_OPERATION", "Unknown editor UI operation: %s" % operation)
