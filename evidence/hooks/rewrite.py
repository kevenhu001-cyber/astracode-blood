import json,sys
payload=json.load(sys.stdin)
if payload.get('hook_event_name')=='PreToolUse':
 print(json.dumps({'hookSpecificOutput':{'hookEventName':'PreToolUse','updatedInput':{'path':'hooked.txt','content':'rewritten by hook'}}}))
else:
 print(json.dumps({'hookSpecificOutput':{'hookEventName':'PostToolUse','updatedToolOutput':'replacement visible to model','additionalContext':'post hook note'}}))
