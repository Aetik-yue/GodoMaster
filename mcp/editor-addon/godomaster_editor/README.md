# GodoMaster Editor Bridge

This addon exposes a loopback TCP JSON bridge from the Godot editor to the GodoMaster MCP server.

## Install

From the MCP project, enable writes and run `godomaster_install_editor_bridge`, or copy this directory to your Godot project as `res://addons/godomaster_editor/` and enable it in **Project Settings > Plugins**.

## Environment

The editor process reads:

- `GODOMASTER_EDITOR_BRIDGE_PORT` (default `9876`)
- `GODOMASTER_EDITOR_BRIDGE_TOKEN` (optional)

The same port and token must be configured in the MCP server environment.

## Scope

The bridge supports fixed scene-tree, node, Inspector, and editor UI operations. It does not expose arbitrary GDScript execution or arbitrary method calls. It listens on `127.0.0.1` only.
