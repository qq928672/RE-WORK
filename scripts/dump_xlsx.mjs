import XLSX from 'xlsx';
for (const f of process.argv.slice(2)) {
  const wb = XLSX.readFile(f);
  console.log('#####', f.split(/[\\/]/).pop());
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    console.log('--- sheet', name, ws['!ref'], 'merges', JSON.stringify(ws['!merges'] || []));
    for (const addr of Object.keys(ws).filter((k) => !k.startsWith('!'))) {
      const c = ws[addr];
      console.log(addr, JSON.stringify(c.w ?? c.v), c.f ? 'f=' + c.f : '');
    }
  }
}
