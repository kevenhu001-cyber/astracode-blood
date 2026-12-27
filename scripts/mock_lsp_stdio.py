import sys,json

def read_frame():
    headers={}
    while True:
        line=sys.stdin.buffer.readline()
        if not line: return None
        line=line.strip()
        if not line: break
        k,v=line.decode('ascii').split(':',1)
        headers[k.lower()]=v.strip()
    n=int(headers.get('content-length','0'))
    if n<=0: return None
    return json.loads(sys.stdin.buffer.read(n))

def write(msg):
    body=json.dumps(msg,separators=(',',':')).encode()
    sys.stdout.buffer.write(b'Content-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body)
    sys.stdout.buffer.flush()

while True:
    msg=read_frame()
    if msg is None: break
    mid=msg.get('id'); method=msg.get('method')
    if method=='initialize':
        write({'jsonrpc':'2.0','id':mid,'result':{'capabilities':{'hoverProvider':True,'definitionProvider':True,'referencesProvider':True,'documentSymbolProvider':True},'serverInfo':{'name':'mock-lsp','version':'0.1'}}})
    elif method in ('initialized','textDocument/didOpen'):
        pass
    elif method=='textDocument/hover':
        write({'jsonrpc':'2.0','id':mid,'result':{'contents':{'kind':'markdown','value':'mock hover documentation'},'range':{'start':{'line':0,'character':0},'end':{'line':0,'character':4}}}})
    elif method=='textDocument/documentSymbol':
        write({'jsonrpc':'2.0','id':mid,'result':[{'name':'mock_symbol','kind':12,'range':{'start':{'line':0,'character':0},'end':{'line':0,'character':4}},'selectionRange':{'start':{'line':0,'character':0},'end':{'line':0,'character':4}}}]})
    elif method=='shutdown':
        write({'jsonrpc':'2.0','id':mid,'result':None})
    elif method=='exit':
        break
    elif mid is not None:
        write({'jsonrpc':'2.0','id':mid,'error':{'code':-32601,'message':'method not found'}})
