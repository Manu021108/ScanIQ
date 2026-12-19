from retrieval import chunks,ranked
from types import SimpleNamespace
rows=list(chunks([SimpleNamespace(id="a",pages=["first","second"])]))
assert rows[1]==("a",2,"second")
assert ranked(rows,[[1,0],[0,1],[1,0]])[0]==rows[1]
assert len(list(chunks([SimpleNamespace(id="b",pages=["a"*1500])])))==2
print("3 retrieval checks passed")
