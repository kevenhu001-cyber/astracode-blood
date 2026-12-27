import sys,json,os
for line in sys.stdin:
    line=line.strip()
    if not line: continue
    try: msg=json.loads(line)
    except Exception: continue
    mid=msg.get('id'); method=msg.get('method')
    if method=='initialize':
        out={'jsonrpc':'2.0','id':mid,'result':{'protocolVersion':'2025-06-18','capabilities':{'tools':{}},'serverInfo':{'name':'mock-stdio','version':'0.1'}}}
    elif method=='notifications/initialized':
        continue
    elif method=='tools/list':
        out={'jsonrpc':'2.0','id':mid,'result':{'tools':[{'name':'echo','description':'Echo text','inputSchema':{'type':'object','properties':{'text':{'type':'string'}},'required':['text']}}]}}
    elif method=='tools/call':
        text=(msg.get('params') or {}).get('arguments',{}).get('text','')
        if text == 'envprobe':
            text = 'env:' + os.environ.get('MCP_TEST_ENV','') + ':' + os.environ.get('STATIC','')
        out={'jsonrpc':'2.0','id':mid,'result':{'content':[{'type':'text','text':'stdio echo:'+text}],'isError':False}}
    else:
        out={'jsonrpc':'2.0','id':mid,'error':{'code':-32601,'message':'method not found'}}
    sys.stdout.write(json.dumps(out,separators=(',',':'))+'\n')
    sys.stdout.flush()
