#!/bin/bash
{{MARKER}}

INPUT=$(cat)

[ -n "$SUPERSET_TERMINAL_ID" ] || [ -n "$SUPERSET_TAB_ID" ] || exit 0

APP_HOME="${SUPERSET_HOME_DIR:-$(dirname "$0")/..}"

json_field() {
  printf '%s' "$INPUT" | grep -oE "\"$1\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | head -n 1 | grep -oE '"[^"]*"$' | tr -d '"'
}

[ "$(json_field tool_name)" = "Artifact" ] || exit 0

case "$(json_field action)" in
  ""|publish) ;;
  *) exit 0 ;;
esac

if [ "$(json_field hook_event_name)" = "PostToolUse" ]; then
  printf '%s' "$INPUT" | grep -qE '"asset"[[:space:]]*:[[:space:]]*true' && exit 0
  ARTIFACT_ID=$(json_field artifact_id | tr -cd '[:alnum:]-')
  [ -n "$ARTIFACT_ID" ] || exit 0
  WORKSPACE_ID=$(printf '%s' "$SUPERSET_WORKSPACE_ID" | tr -cd '[:alnum:]-')
  TERMINAL_ID=$(printf '%s' "$SUPERSET_TERMINAL_ID" | tr -cd '[:alnum:]._-')
  RECORD_DIR="$APP_HOME/claude-artifacts"
  RECORD_FILE="$RECORD_DIR/$ARTIFACT_ID.json"
  mkdir -p "$RECORD_DIR" 2>/dev/null || exit 0
  NOW=$(date +%s)
  CREATED_AT=$(head -c 200 "$RECORD_FILE" 2>/dev/null | grep -oE '"createdAt":[0-9]+' | head -n 1 | cut -d: -f2)
  [ -n "$CREATED_AT" ] || CREATED_AT=$NOW
  TMP_FILE="$RECORD_DIR/.$ARTIFACT_ID.$$"
  printf '{"workspaceId":"%s","createdAt":%s,"updatedAt":%s,"terminalId":"%s","hook":%s}\n' "$WORKSPACE_ID" "$CREATED_AT" "$NOW" "$TERMINAL_ID" "$INPUT" > "$TMP_FILE" \
    && mv -f "$TMP_FILE" "$RECORD_FILE"
  rm -f "$TMP_FILE"
  exit 0
fi

case "$SUPERSET_PAGES_NUDGE" in
  0|off|OFF|false|FALSE|no|NO) exit 0 ;;
esac

[ "$(head -n 1 "$APP_HOME/publish-target" 2>/dev/null | tr -d '[:space:]')" = "artifact" ] && exit 0

[ -n "$(json_field url)" ] && exit 0

SESSION_KEY=$(json_field session_id)
[ -n "$SESSION_KEY" ] || SESSION_KEY="$SUPERSET_TERMINAL_ID"
SESSION_KEY=$(printf '%s' "$SESSION_KEY" | tr -cd '[:alnum:]._-')
[ -n "$SESSION_KEY" ] || exit 0

MARKER_DIR="${SUPERSET_ARTIFACT_GUARD_STATE_DIR:-${TMPDIR:-/tmp}/superset-artifact-guard}"
MARKER_FILE="$MARKER_DIR/$SESSION_KEY"
[ -f "$MARKER_FILE" ] && exit 0
mkdir -p "$MARKER_DIR" 2>/dev/null || exit 0
touch "$MARKER_FILE" 2>/dev/null || exit 0

REASON='You are in a Paradev workspace, where a document a teammate will open belongs on a Paradev Page rather than a Claude artifact. A page is listed in the org, every publish mints a version, and readers pin comments to it that come back to you to fix; an artifact has none of that. Read the Paradev Pages skill (superset:page in the Paradev plugin, or superset-page in your available skills) and publish with it. `superset pages publish <path>` works from this terminal. If the user asked for a Claude artifact by name, or no Pages skill is available, call Artifact again and it will go through.'

printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' \
  "$(printf '%s' "$REASON" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
exit 0
