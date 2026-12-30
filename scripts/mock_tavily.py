import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class H(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_POST(self):
        n=int(self.headers.get('content-length','0'))
        body=json.loads(self.rfile.read(n) or b'{}')
        query=body.get('query','')
        payload=json.dumps({'results':[{'title':'Blood language result','url':'https://example.invalid/blood','content':'deterministic mock result for '+query}]},separators=(',',':')).encode()
        self.send_response(200)
        self.send_header('content-type','application/json')
        self.send_header('content-length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

ThreadingHTTPServer(('127.0.0.1',18236),H).serve_forever()
