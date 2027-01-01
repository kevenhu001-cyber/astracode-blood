import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

def sse(obj):
    return ("data: "+json.dumps(obj,separators=(',',':'))+"\n\n").encode()

class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        n=int(self.headers.get('content-length','0'))
        body=json.loads(self.rfile.read(n))
        system_text='\n'.join(m.get('content','') for m in body.get('messages',[]) if m.get('role')=='system')
        user_text='\n'.join(m.get('content','') for m in body.get('messages',[]) if m.get('role')=='user')
        user_parts=[m.get('content','') for m in body.get('messages',[]) if m.get('role')=='user']
        latest_user_text=user_parts[-1] if user_parts else ''
        tool_names=[t.get('function',{}).get('name','') for t in body.get('tools',[]) if isinstance(t,dict)]
        log_path=os.environ.get('MOCK_OPENAI_LOG')
        if log_path:
            with open(log_path,'a',encoding='utf-8') as log:
                log.write(json.dumps({
                    'model':body.get('model'),
                    'stream':body.get('stream'),
                    'reasoning_effort':body.get('reasoning_effort'),
                    'saw_tool':any(m.get('role')=='tool' for m in body.get('messages',[])),
                    'saw_plan_profile':'Agent profile: plan' in system_text,
                    'offers_write_file':'write_file' in tool_names,
                },separators=(',',':'))+'\n')
        tool_messages=[m for m in body.get('messages',[]) if m.get('role')=='tool']
        saw_tool=len(tool_messages)>0
        latest_tool_name=tool_messages[-1].get('name','') if tool_messages else ''
        reasoning_events=[]
        if body.get('reasoning_effort'):
            reasoning_events=[
              {"id":"r1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"reasoning_content":"Considering the workspace and safest next step. "},"finish_reason":None}]},
              {"id":"r2","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"reasoning_content":"I will verify before editing."},"finish_reason":None}]},
            ]
        def final_events(text):
            return [
              {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":text},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":4}},
            ]
        if 'Agent profile: plan' in system_text:
            events=reasoning_events+final_events('plan agent response')
            payload=b''.join(sse(x) for x in events)+b'data: [DONE]\n\n'
            self.send_response(200)
            self.send_header('content-type','text/event-stream')
            self.send_header('content-length',str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        is_compact=any(m.get('role')=='system' and 'compact coding-agent' in m.get('content','') for m in body.get('messages',[]))
        if is_compact and not body.get('stream'):
            payload=json.dumps({
              "id":"compact","object":"chat.completion","model":body.get('model','mock-model'),
              "choices":[{"index":0,"message":{"role":"assistant","content":"MOCK COMPACTION SUMMARY: preserve objective, files, decisions, and next steps"},"finish_reason":"stop"}],
              "usage":{"prompt_tokens":120,"completion_tokens":18}
            },separators=(',',':')).encode()
            self.send_response(200)
            self.send_header('content-type','application/json')
            self.send_header('content-length',str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if not saw_tool and 'delegate to plan agent' in latest_user_text:
            args='{"type":"plan","prompt":"plan child task","max_turns":1}'
            events=reasoning_events+[{"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call1","type":"function","function":{"name":"spawn_agent","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure todo wrap' in latest_user_text:
            long_todo='Implement the native renderer with a deliberately long todo title that wraps across multiple lines and includes supercalifragilisticexpialidocioussupercalifragilisticexpialidocious as an unbreakable tail'
            args=json.dumps({'todos':[
              {'content':'Inspect repository','status':'completed','priority':'medium'},
              {'content':long_todo,'status':'in_progress','priority':'high'},
              {'content':'Verify pixel parity','status':'pending','priority':'low'},
            ]},separators=(',',':'))
            events=[{"id":"todowrap1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"todowraptool1","type":"function","function":{"name":"todo_write","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}]
        elif saw_tool and latest_tool_name == 'todo_write' and 'measure todo wrap' in user_text:
            events=final_events('todo wrap measurement done')
        elif not saw_tool and 'measure todo tool' in latest_user_text:
            args=json.dumps({'todos':[
              {'content':'Inspect repository','status':'completed','priority':'medium'},
              {'content':'Implement native todo renderer','status':'in_progress','priority':'high'},
              {'content':'Verify pixel parity','status':'pending','priority':'low'},
            ]},separators=(',',':'))
            events=[{"id":"todo1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"todotool1","type":"function","function":{"name":"todo_write","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}]
        elif not saw_tool and 'measure read chip' in latest_user_text:
            args=json.dumps({'path':'hello.txt','max_chars':200},separators=(',',':'))
            events=[{"id":"rchip","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"readchip1","type":"function","function":{"name":"read_file","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'read missing file' in latest_user_text:
            args='{"path":"missing-hook-target.txt"}'
            events=reasoning_events+[{"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call1","type":"function","function":{"name":"read_file","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure reasoning collapse' in latest_user_text:
            reasoning_text='First reasoning line for collapse measurement.\nSecond reasoning line uses the generated twenty-one pixel line box.\nThird reasoning line completes the deterministic fixture.'
            reasoning_parts=[reasoning_text[:70],reasoning_text[70:]]
            events=[
              {"id":"rr1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"reasoning_content":reasoning_parts[0]},"finish_reason":None}]},
              {"id":"rr2","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"reasoning_content":reasoning_parts[1]},"finish_reason":None}]},
            ]+final_events('reasoning measurement done')
        elif not saw_tool and 'measure skill permission' in latest_user_text:
            args=json.dumps({'name':'validation-skill'},separators=(',',':'))
            events=reasoning_events+[{"id":"skillperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"skillpermcall1","type":"function","function":{"name":"use_skill","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure fallback permission' in latest_user_text:
            args=json.dumps({'text':'fallback permission proof','tags':['validation']},separators=(',',':'))
            events=reasoning_events+[{"id":"fallbackperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"fallbackpermcall1","type":"function","function":{"name":"memory_write","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure webfetch permission' in latest_user_text:
            args=json.dumps({'url':'http://127.0.0.1:18235/hello.txt','max_chars':200},separators=(',',':'))
            events=reasoning_events+[{"id":"webfetchperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"webfetchpermcall1","type":"function","function":{"name":"web_fetch","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure search permission' in latest_user_text:
            args=json.dumps({'query':'blood language','max_results':1},separators=(',',':'))
            events=reasoning_events+[{"id":"searchperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"searchpermcall1","type":"function","function":{"name":"web_search","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure mcp permission' in latest_user_text:
            args=json.dumps({'server':'validation-mcp','name':'echo','arguments':{'text':'hello permission'}},separators=(',',':'))
            events=reasoning_events+[{"id":"mcpperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"mcppermcall1","type":"function","function":{"name":"mcp_call_tool","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif body.get('messages') and body.get('messages')[-1].get('role') == 'user' and 'measure floating shell permission' in latest_user_text:
            args=json.dumps({'command':'printf alpha > shell-proof.txt # floating_wrap_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'},separators=(',',':'))
            events=reasoning_events+[{"id":"floatshellperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"floatshellpermcall1","type":"function","function":{"name":"shell","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure shell permission' in latest_user_text:
            args=json.dumps({'command':'printf alpha > shell-proof.txt'},separators=(',',':'))
            events=reasoning_events+[{"id":"shellperm1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"shellpermcall1","type":"function","function":{"name":"shell","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'exercise long shell' in latest_user_text:
            shell_command='echo alpha\necho beta\necho gamma\necho delta\necho epsilon\necho zeta'
            shell_args=json.dumps({'command':shell_command},separators=(',',':'))
            events=reasoning_events+[{"id":"longshell","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"longshelltool1","type":"function","function":{"name":"shell","arguments":shell_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":14,"completion_tokens":7}}]
        elif not saw_tool and 'exercise tools' in latest_user_text:
            read_args=json.dumps({'path':'hello.txt','max_chars':200},separators=(',',':'))
            shell_args=json.dumps({'command':'sleep 1; printf "tool-shell-ok\\n"'},separators=(',',':'))
            write_args=json.dumps({'path':'tool-demo.txt','content':'tool demo content\n'},separators=(',',':'))
            events=reasoning_events+[{"id":"multi1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"readtool1","type":"function","function":{"name":"read_file","arguments":read_args}},{"index":1,"id":"shelltool1","type":"function","function":{"name":"shell","arguments":shell_args}},{"index":2,"id":"writetool1","type":"function","function":{"name":"write_file","arguments":write_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":16,"completion_tokens":8}}]
        elif not saw_tool and 'exercise web fetch' in latest_user_text:
            fetch_args=json.dumps({'url':'http://127.0.0.1:18235/hello.txt','max_chars':200},separators=(',',':'))
            search_args=json.dumps({'query':'blood language','max_results':1},separators=(',',':'))
            read_args=json.dumps({'path':'hello.txt','max_chars':200},separators=(',',':'))
            events=reasoning_events+[{"id":"webfetch1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"webtool1","type":"function","function":{"name":"web_fetch","arguments":fetch_args}},{"index":1,"id":"websearch1","type":"function","function":{"name":"web_search","arguments":search_args}},{"index":2,"id":"webread1","type":"function","function":{"name":"read_file","arguments":read_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":18,"completion_tokens":8}}]
        elif not saw_tool and 'exercise long mcp tool' in latest_user_text:
            mcp_args=json.dumps({'server':'validation-mcp','name':'long_echo','arguments':{'count':30}},separators=(',',':'))
            events=reasoning_events+[{"id":"longmcp1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"longmcptool1","type":"function","function":{"name":"mcp_call_tool","arguments":mcp_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":14,"completion_tokens":7}}]
        elif not saw_tool and 'exercise mcp tool' in latest_user_text:
            mcp_args=json.dumps({'server':'validation-mcp','name':'echo','arguments':{'text':'hello mcp'}},separators=(',',':'))
            events=reasoning_events+[{"id":"mcp1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"mcptool1","type":"function","function":{"name":"mcp_call_tool","arguments":mcp_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}]
        elif 'measure floating running' in latest_user_text:
            time.sleep(5.5)
            events=final_events('floating running duration done')
        elif body.get('messages') and body.get('messages')[-1].get('role') == 'user' and 'exercise two writes' in latest_user_text:
            write_one=json.dumps({'path':'hello.txt','content':'first permission write'},separators=(',',':'))
            write_two=json.dumps({'path':'second.txt','content':'second permission write'},separators=(',',':'))
            events=reasoning_events+[{"id":"twowrites1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"twowritea","type":"function","function":{"name":"write_file","arguments":write_one}},{"index":1,"id":"twowriteb","type":"function","function":{"name":"write_file","arguments":write_two}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":14,"completion_tokens":8}}]
        elif not saw_tool and 'exercise fallback grid' in latest_user_text:
            fallback_grid_args=json.dumps({'text':'hello','count':2,'flag':True,'none':None},separators=(',',':'))
            events=reasoning_events+[{"id":"fallbackgrid1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"fallbackgridtool1","type":"function","function":{"name":"background_list","arguments":fallback_grid_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'exercise fallback tool' in latest_user_text:
            events=reasoning_events+[{"id":"fallback1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"fallbacktool1","type":"function","function":{"name":"background_list","arguments":"{}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'exercise skill tool' in latest_user_text:
            skill_args=json.dumps({'name':'validation-skill'},separators=(',',':'))
            events=reasoning_events+[{"id":"skill1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"skilltool1","type":"function","function":{"name":"use_skill","arguments":skill_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}]
        elif not saw_tool and 'exercise long skill tool' in latest_user_text:
            skill_args=json.dumps({'name':'long-skill'},separators=(',',':'))
            events=reasoning_events+[{"id":"longskill1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"longskilltool1","type":"function","function":{"name":"use_skill","arguments":skill_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}]
        elif not saw_tool and 'exercise many reads' in latest_user_text:
            read_args=json.dumps({'path':'hello.txt','max_chars':200},separators=(',',':'))
            calls=[{"index":i,"id":f"manyread{i}","type":"function","function":{"name":"read_file","arguments":read_args}} for i in range(20)]
            events=reasoning_events+[{"id":"manyreads","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":calls},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":30,"completion_tokens":12}}]
        elif not saw_tool and 'measure task stop start long background task' in latest_user_text:
            args=json.dumps({"command":"printf 'stop-me\\n'; sleep 300"},separators=(',',':'))
            events=reasoning_events+[{"id":"bgstopstart","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgstopcall1","type":"function","function":{"name":"background_start","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'measure long task output start long background task' in latest_user_text:
            lines=''.join(f'b{line}\n' for line in range(1,13))
            args=json.dumps({"command":"printf '"+lines+"'; sleep 300"},separators=(',',':'))
            events=reasoning_events+[{"id":"bglongmany","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgcalllongmany","type":"function","function":{"name":"background_start","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'start long background task' in latest_user_text:
            args=json.dumps({"command":"printf 'bg-long-ready\\n'; sleep 300"},separators=(',',':'))
            events=reasoning_events+[{"id":"bglong","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgcalllong","type":"function","function":{"name":"background_start","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'start background task' in latest_user_text:
            args=json.dumps({"command":"printf 'bg-ready\\n'; sleep 4"},separators=(',',':'))
            events=reasoning_events+[{"id":"bg1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgcall1","type":"function","function":{"name":"background_start","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        elif not saw_tool and 'complex implementation task' in latest_user_text:
            events=reasoning_events+[{"id":"e1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"enterplan1","type":"function","function":{"name":"EnterPlanMode","arguments":"{}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":4}}]
        elif body.get('messages') and body.get('messages')[-1].get('role') == 'user' and ('revise the plan' in latest_user_text.lower() or 'keep it smaller' in latest_user_text.lower()):
            plan_text='## Revised implementation plan\n\n1. Keep the safe workspace inspection step.\n2. Make the smallest implementation change requested by the feedback.\n3. Run focused verification before committing.'
            args='{"plan":"## Revised implementation plan\\n\\n1. Keep the safe workspace inspection step.\\n2. Make the smallest implementation change requested by the feedback.\\n3. Run focused verification before committing."}'
            events=reasoning_events+[
              {"id":"rp","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":plan_text},"finish_reason":None}]},
              {"id":"rp2","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"exitrevise1","type":"function","function":{"name":"ExitPlanMode","arguments":args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":22,"completion_tokens":9}},
            ]
        elif saw_tool and latest_tool_name == 'todo_write' and 'measure todo tool' in user_text:
            events=final_events('todo measurement done')
        elif saw_tool and latest_tool_name in ('background_start',) and 'measure task stop' in user_text:
            task_id='missing-task'
            try:
                content=tool_messages[-1].get('content','')
                if isinstance(content,list):
                    content=''.join(part.get('text','') for part in content if isinstance(part,dict))
                task_id=json.loads(content).get('id','missing-task')
            except Exception:
                pass
            stop_args=json.dumps({'id':task_id},separators=(',',':'))
            events=reasoning_events+[{"id":"bgstop1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgstoptool1","type":"function","function":{"name":"background_cancel","arguments":stop_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":16,"completion_tokens":7}}]
        elif saw_tool and latest_tool_name in ('background_start',) and ('measure task output' in user_text or 'measure long task output' in user_text):
            task_id='missing-task'
            try:
                content=tool_messages[-1].get('content','')
                if isinstance(content,list):
                    content=''.join(part.get('text','') for part in content if isinstance(part,dict))
                task_id=json.loads(content).get('id','missing-task')
            except Exception:
                pass
            out_args=json.dumps({'id':task_id,'max_chars':1200},separators=(',',':'))
            events=reasoning_events+[{"id":"bgout1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"bgoutputtool1","type":"function","function":{"name":"background_output","arguments":out_args}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":16,"completion_tokens":7}}]
        elif saw_tool and latest_tool_name in ('enter_plan_mode','EnterPlanMode'):
            plan_text='Here is the implementation plan.'
            events=reasoning_events+[
              {"id":"p","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":plan_text},"finish_reason":None}]},
              {"id":"p2","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"exitplan1","type":"function","function":{"name":"ExitPlanMode","arguments":"{\"plan\":\"## Implementation plan\\n\\n1. Inspect the current workspace and identify the smallest safe change.\\n2. Patch the implementation behind the existing architecture.\\n3. Run focused tests, then broader regression checks.\\n4. Review the diff before committing.\",\"allowedPrompts\":[{\"tool\":\"Bash\",\"prompt\":\"run tests\"}]}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":18,"completion_tokens":9}},
            ]
        elif not saw_tool and 'draft implementation plan' in latest_user_text:
            plan_text='Here is the implementation plan.'
            events=reasoning_events+[
              {"id":"p","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":plan_text},"finish_reason":None}]},
              {"id":"p2","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"exitplan1","type":"function","function":{"name":"ExitPlanMode","arguments":"{\"plan\":\"## Implementation plan\\n\\n1. Inspect the current workspace and identify the smallest safe change.\\n2. Patch the implementation behind the existing architecture.\\n3. Run focused tests, then broader regression checks.\\n4. Review the diff before committing.\",\"allowedPrompts\":[{\"tool\":\"Bash\",\"prompt\":\"run tests\"}]}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":18,"completion_tokens":9}},
            ]
        elif saw_tool and latest_tool_name in ('exit_plan_mode','ExitPlanMode'):
            events=reasoning_events+[{"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"callwrite","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.txt\",\"content\":\"hello from integration\"}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":5}}]
        elif not saw_tool and 'show markdown code' in latest_user_text:
            markdown='Here is a copyable example.\n\n```python\nprint("toast validation")\n```'
            events=reasoning_events+[
              {"id":"md1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":markdown},"finish_reason":"stop"}],"usage":{"prompt_tokens":18,"completion_tokens":9}},
            ]
        elif not saw_tool:
            events=reasoning_events+[{"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call1","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.txt\",\"content\":\"hello from integration\"}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}]
        else:
            events=reasoning_events+[
              {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"hello "},"finish_reason":None}]},
              {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"done"},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":4}},
            ]
        payload=b''.join(sse(x) for x in events)+b'data: [DONE]\n\n'
        self.send_response(200)
        self.send_header('content-type','text/event-stream')
        self.send_header('content-length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

ThreadingHTTPServer(('127.0.0.1',18231),H).serve_forever()
