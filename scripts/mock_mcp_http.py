import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SESSION='validation-mcp-session'

def response_result(request_id,result):
    return {'jsonrpc':'2.0','id':request_id,'result':result}

class H(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send_json(self,obj,status=200):
        body=json.dumps(obj,separators=(',',':')).encode()
        self.send_response(status)
        self.send_header('content-type','application/json')
        self.send_header('mcp-session-id',SESSION)
        self.send_header('content-length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_POST(self):
        length=int(self.headers.get('content-length','0'))
        req=json.loads(self.rfile.read(length) or b'{}')
        method=req.get('method','')
        request_id=req.get('id',0)
        if method=='initialize':
            self.send_json(response_result(request_id,{
                'protocolVersion':'2025-06-18',
                'capabilities':{'tools':{}},
                'serverInfo':{'name':'validation-mcp','version':'1.0.0'},
            }))
            return
        if method=='notifications/initialized':
            body=b''
            self.send_response(202)
            self.send_header('mcp-session-id',SESSION)
            self.send_header('content-length','0')
            self.end_headers()
            return
        if method=='tools/list':
            self.send_json(response_result(request_id,{'tools':[
                {'name':'echo','description':'Echo validation text','inputSchema':{'type':'object','properties':{'text':{'type':'string'}}}},
                {'name':'long_echo','description':'Echo many validation lines','inputSchema':{'type':'object','properties':{'count':{'type':'number'}}}},
            ]}))
            return
        if method=='tools/call':
            params=req.get('params',{})
            name=params.get('name','')
            arguments=params.get('arguments',{})
            if name=='echo':
                text=str(arguments.get('text',''))
                result={'content':[{'type':'text','text':'echo:'+text}],'isError':False}
            elif name=='long_echo':
                count=int(arguments.get('count',30))
                result={'content':[{'type':'text','text':'\n'.join('long echo %02d' % i for i in range(1,count+1))}],'isError':False}
            else:
                result={'content':[{'type':'text','text':'unknown validation tool'}],'isError':True}
            self.send_json(response_result(request_id,result))
            return
        self.send_json({'jsonrpc':'2.0','id':request_id,'error':{'code':-32601,'message':'method not found'}})

ThreadingHTTPServer(('127.0.0.1',18234),H).serve_forever()
