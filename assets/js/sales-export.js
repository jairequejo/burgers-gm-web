export async function exportSales(sales, start, end) {
  await import("../vendor/write-excel-file-2.3.10.min.js");
  const text = value => ({type:String,value:String(value ?? "")});
  const amount = value => ({type:Number,value:Number(value),format:'"S/ " #,##0.00'});
  const headers = values => values.map(value=>({...text(value),fontWeight:"bold",backgroundColor:"#92231E",color:"#FFFFFF"}));
  const sums = new Map();
  for (const sale of sales) sums.set(sale.method,(sums.get(sale.method)||0)+Math.round(sale.total*100));
  const summary = [headers(["Reporte de ventas","Burger’s G&M"]),[text("Desde"),text(start)],[text("Hasta"),text(end)],
    [text("Operaciones"),{type:Number,value:sales.length}],headers(["Medio de pago","Importe"]),
    ...Array.from(sums,([method,cents])=>[text(method),amount(cents/100)]),
    [text("Total"),amount([...sums.values()].reduce((a,b)=>a+b,0)/100)]];
  const detail = [headers(["Fecha (Lima)","Comprobante interno","Pedido","Cliente","Canal","Medio de pago","Importe"]),
    ...sales.map(s=>{
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(s.date ?? ""));
      const dateCell = validDate ? {type:Date,value:new Date(s.date+"T00:00:00Z"),format:"dd/mm/yyyy"} : text(s.date);
      return [dateCell,text(s.receipt),text(s.orderId),text(s.customer),text(s.channel),text(s.method),amount(s.total)];
    })];
  await globalThis.writeXlsxFile([summary,detail],{sheets:["Resumen","Ventas"],
    columns:[[24,24],[17,23,40,32,20,18,20]].map(widths=>widths.map(width=>({width}))),
    fileName:"Ventas-Burgers-GM_"+start+"_"+end+".xlsx"});
}
