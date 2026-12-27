import s3fs,sys,pyarrow.dataset as ds,pyarrow as pa,pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
theme,ty,cols=sys.argv[1],sys.argv[2],sys.argv[3].split(',')
fs=s3fs.S3FileSystem(anon=True,client_kwargs={'region_name':'us-west-2'})
F=ds.field
f=(F('bbox','xmin')>101.675)&(F('bbox','xmin')<101.728)&(F('bbox','ymin')>3.140)&(F('bbox','ymin')<3.195)
def go(p):
    fr=next(ds.dataset(p,filesystem=fs,format='parquet').get_fragments()).subset(f)
    return fr.to_table(filter=f,columns=cols) if fr.row_groups else None
with ThreadPoolExecutor(32) as ex: ts=[t for t in ex.map(go,fs.ls(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={ty}/')) if t is not None]
t=pa.concat_tables(ts,promote_options='permissive'); pq.write_table(t,ty+'.parquet'); print(ty,t.num_rows)
