export const STATES = [
  ['01','Jammu and Kashmir'],['02','Himachal Pradesh'],['03','Punjab'],['04','Chandigarh'],['05','Uttarakhand'],['06','Haryana'],['07','Delhi'],['08','Rajasthan'],['09','Uttar Pradesh'],['10','Bihar'],['11','Sikkim'],['12','Arunachal Pradesh'],['13','Nagaland'],['14','Manipur'],['15','Mizoram'],['16','Tripura'],['17','Meghalaya'],['18','Assam'],['19','West Bengal'],['20','Jharkhand'],['21','Odisha'],['22','Chhattisgarh'],['23','Madhya Pradesh'],['24','Gujarat'],['26','Dadra and Nagar Haveli and Daman and Diu'],['27','Maharashtra'],['28','Andhra Pradesh (old code)'],['29','Karnataka'],['30','Goa'],['31','Lakshadweep'],['32','Kerala'],['33','Tamil Nadu'],['34','Puducherry'],['35','Andaman and Nicobar Islands'],['36','Telangana'],['37','Andhra Pradesh'],['38','Ladakh']
];

export const DEFAULT_CATEGORIES = ['General','Groceries','Food & beverages','Personal care','Stationery','Services','Repairs','Other'];
export const DEFAULT_EXPENSES = ['Rent','Salary','Electricity','Transport','Packaging','Internet & phone','Repairs','Other'];

export function createInitialState() {
  return {
    schemaVersion: 1,
    business: {
      name: '', type: 'retail', phone: '', email: '', address: '', city: '', state: 'Maharashtra', stateCode: '27', pincode: '', gstRegistered: false, gstin: '', upiId: '', bankName: '', bankAccount: '', bankIfsc: '', logoData: '', signatureData: '', signatory: '', designation: '', billColor: '#6558a7', udyam: '', enterpriseType: '', msmeNote: true, terms: 'Goods once sold will not be taken back.', invoicePrefix: 'INV'
    },
    settings: { theme: 'system', currency: 'INR', taxInclusiveDefault: false, printSize: 'A4', invoiceSeries: {}, billFields: [], defaultPaymentMode: 'cash', pinHash: '', appLock: false },
    items: [], parties: [], invoices: [], payments: [], expenses: [], capital: [], stockMovements: [], cashTransfers: [], cashCounts: [], categories: DEFAULT_CATEGORIES.map((name, i) => ({ id: `cat-${i+1}`, name })), expenseCategories: DEFAULT_EXPENSES,
    cashOpening: { date: '', cashPaise: 0, bankPaise: 0, set: false },
    backups: [], createdAt: new Date().toISOString(), lastAutoBackup: ''
  };
}

export const clone = value => JSON.parse(JSON.stringify(value));
export const id = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
export const todayISO = () => { const now=new Date(); return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10); };
export const parseMoney = value => {
  let s = String(value ?? '').trim().replace(/[₹\s]/g, '');
  if (!s) return 0;
  if (s.includes(',') && !s.includes('.') && /,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const formatMoney = paise => new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', minimumFractionDigits:2, maximumFractionDigits:2 }).format((Number(paise)||0)/100);
export const moneyInput = paise => ((Number(paise)||0)/100).toFixed(2);
export const parseQty = value => {
  const n = Number(String(value ?? '').trim().replace(/,/g,''));
  return Number.isFinite(n) ? Math.round(n*1000) : 0;
};
export const qtyText = milli => {
  const n = (Number(milli)||0)/1000;
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/,'').replace(/\.$/,'');
};
export const formatDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : '—';
export const sum = (arr, fn) => arr.reduce((a,x)=>a+fn(x),0);
export const financialYear = (dateISO = todayISO()) => {
  const d = new Date(`${dateISO}T00:00:00`), y = d.getFullYear(), start = d.getMonth() >= 3 ? y : y-1;
  return `${String(start).slice(-2)}-${String(start+1).slice(-2)}`;
};
export function makeInvoiceNumber(state, type, dateISO) {
  const map = { sale: 'INV', purchase: 'PUR', estimate: 'EST', sale_return: 'CRN', purchase_return: 'DBN', challan: 'DCN' };
  const series = state.settings.invoiceSeries || (state.settings.invoiceSeries = {});
  const key = `${type}:${financialYear(dateISO)}`;
  const n = (series[key] || 0) + 1; series[key] = n;
  const rawPrefix = type === 'sale' ? (state.business.invoicePrefix || map[type]) : (map[type] || 'DOC');
  const prefix = String(rawPrefix || 'DOC').trim().toUpperCase().slice(0, 8);
  return `${prefix}${financialYear(dateISO).replace('-', '')}${String(n).padStart(4,'0')}`;
}

export function calculateDocument(lines, options = {}) {
  const gstEnabled = !!options.gstEnabled && options.type !== 'challan';
  const overallDiscount = Math.max(0, Number(options.discountPaise)||0);
  const lineParts = lines.map(line => {
    const qty = Math.max(0, Number(line.qtyMilli)||0);
    const rate = Math.max(0, Number(line.ratePaise)||0);
    const raw = Math.round(qty * rate / 1000);
    const discPct = Math.min(100, Math.max(0, Number(line.discountPct)||0));
    const afterLineDiscount = Math.max(0, raw - Math.round(raw * discPct / 100));
    const taxRate = gstEnabled ? Math.max(0, Number(line.gstRateBp)||0) : 0;
    return { ...line, rawPaise: raw, afterLineDiscountPaise: afterLineDiscount, taxRateBp: taxRate };
  });
  const base = sum(lineParts, l => l.afterLineDiscountPaise);
  const docDiscount = Math.min(base, overallDiscount);
  let taxable = 0, cgst = 0, sgst = 0, igst = 0, total = 0;
  const sameState = String(options.businessStateCode||'') === String(options.placeOfSupplyCode||options.businessStateCode||'');
  const detailed = lineParts.map(line => {
    const share = base ? Math.round(docDiscount * line.afterLineDiscountPaise / base) : 0;
    const net = Math.max(0, line.afterLineDiscountPaise - share);
    const r = line.taxRateBp;
    let taxBase = net, taxAmount = 0;
    if (r > 0 && line.taxInclusive) {
      taxBase = Math.round(net * 10000 / (10000 + r));
      taxAmount = net - taxBase;
    } else if (r > 0) {
      taxAmount = Math.round(net * r / 10000);
    }
    const lcgst = r > 0 && sameState ? Math.round(taxAmount/2) : 0;
    const lsgst = r > 0 && sameState ? taxAmount - lcgst : 0;
    const ligst = r > 0 && !sameState ? taxAmount : 0;
    const lineTotal = r > 0 && line.taxInclusive ? net : net + taxAmount;
    taxable += taxBase; cgst += lcgst; sgst += lsgst; igst += ligst; total += lineTotal;
    return { ...line, documentDiscountPaise: share, taxablePaise: taxBase, cgstPaise: lcgst, sgstPaise: lsgst, igstPaise: ligst, taxPaise: taxAmount, lineTotalPaise: lineTotal };
  });
  const roundOff = Number(options.roundOffPaise)||0;
  if (options.type === 'challan') return { lines:detailed, subtotalPaise:base, discountPaise:docDiscount, taxablePaise:0, cgstPaise:0, sgstPaise:0, igstPaise:0, totalTaxPaise:0, totalPaise:0, roundOffPaise:0 };
  const totalPaise = Math.max(0, total + roundOff);
  return { lines:detailed, subtotalPaise:base, discountPaise:docDiscount, taxablePaise:taxable, cgstPaise:cgst, sgstPaise:sgst, igstPaise:igst, totalTaxPaise:cgst+sgst+igst, totalPaise, roundOffPaise:roundOff };
}

export function gstinLooksValid(gstin) {
  const value = String(gstin||'').trim().toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) return false;
  const chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let factor=2, sum=0;
  for(let i=13;i>=0;i--){const code=chars.indexOf(value[i]);if(code<0)return false;const product=code*factor;sum+=Math.floor(product/36)+(product%36);factor=factor===2?1:2;}
  const check=chars[(36-(sum%36))%36]; return value[14]===check;
}
export function udyamLooksValid(value) { return /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/i.test(String(value||'').trim()); }

const ONES = ['', 'One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const TENS = ['', '', 'Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function underThousand(n) {
  let out=''; if(n>=100){out += `${ONES[Math.floor(n/100)]} Hundred`;n%=100;if(n)out+=' and ';}
  if(n>=20){out += TENS[Math.floor(n/10)];if(n%10)out += ` ${ONES[n%10]}`;} else if(n>0) out += ONES[n];
  return out;
}
export function amountInWords(paise) {
  const raw = Math.round(Number(paise)||0);
  let n = Math.abs(raw);
  let rupees = Math.floor(n/100), cents = n%100;
  if(rupees===0 && cents===0) return 'Zero rupees only';
  const parts=[]; const chunks=[[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[1,'']];
  for(const [size,label] of chunks){const q=Math.floor(rupees/size);if(q){parts.push(`${underThousand(q)}${label?' '+label:''}`);rupees%=size;}}
  return `${raw>=0?'':'Minus '}${parts.join(' ')} rupees${cents?` and ${underThousand(cents)} paise`:''} only`;
}

export function adjustStock(state, itemId, qtyDeltaMilli, reason, refId, date = todayISO()) {
  if (!qtyDeltaMilli) return;
  const item = state.items.find(x=>x.id===itemId);
  if (!item || item.stockTracked === false) return;
  item.stockMilli = (Number(item.stockMilli)||0) + qtyDeltaMilli;
  state.stockMovements.push({ id:id('mov'), itemId, date, qtyChangeMilli:qtyDeltaMilli, reason, refId:refId||'', balanceMilli:item.stockMilli });
}

function partyDocTypes(partyType) { return partyType === 'supplier' ? ['purchase'] : ['sale']; }
function lineBasePaise(lines=[]) {
  return sum(lines,line=>{
    const raw=Math.round(Math.max(0,Number(line.qtyMilli)||0)*Math.max(0,Number(line.ratePaise)||0)/1000);
    const discount=Math.min(100,Math.max(0,Number(line.discountPct)||0));
    return Math.max(0,raw-Math.round(raw*discount/100));
  });
}
export function proportionalReturnDiscount(state,sourceInvoiceId,returnLines=[]) {
  const source=state.invoices.find(x=>x.id===sourceInvoiceId);
  if(!source)return 0;
  const originalBase=lineBasePaise(source.lines||[]),returnBase=lineBasePaise(returnLines);
  if(!originalBase||!returnBase)return 0;
  return Math.min(returnBase,Math.round((Number(source.discountPaise)||0)*returnBase/originalBase));
}
export function proportionalReturnRoundOff(state,sourceInvoiceId,returnLines=[]) {
  const source=state.invoices.find(x=>x.id===sourceInvoiceId);
  if(!source)return 0;
  const originalBase=lineBasePaise(source.lines||[]),returnBase=lineBasePaise(returnLines);
  if(!originalBase||!returnBase)return 0;
  return Math.round((Number(source.roundOffPaise)||0)*returnBase/originalBase);
}
function allocateAgainstOldest(state, partyId, amountPaise, targetTypes) {
  let remainder = Math.max(0, Number(amountPaise)||0);
  const docs = state.invoices.filter(x=>x.partyId===partyId && targetTypes.includes(x.type)).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.createdAt||'').localeCompare(b.createdAt||''));
  const allocations=[];
  for (const doc of docs) {
    const available = Math.max(0, (doc.totalPaise||0) - (doc.paidPaise||0) - (doc.returnAppliedPaise||0));
    const used = Math.min(remainder, available);
    if (used) { doc.paidPaise = (doc.paidPaise||0)+used; allocations.push({invoiceId:doc.id, amountPaise:used}); remainder-=used; }
    if (!remainder) break;
  }
  return { allocations, remainderPaise:remainder };
}

export function saveDocument(state, draft) {
  if (!draft.lines?.length && draft.type !== 'challan') throw new Error('Add at least one item or service.');
  if (draft.type === 'estimate' && draft.convertedToId) throw new Error('This estimate has already been converted.');
  if (draft.type === 'sale_return' || draft.type === 'purchase_return') {
    const source = state.invoices.find(x => x.id === draft.sourceInvoiceId);
    if (!source) throw new Error('Create this return from its original bill.');
    const alreadyReturned = {};
    state.invoices.filter(x => x.sourceInvoiceId === source.id && x.type === draft.type).forEach(ret => ret.lines.forEach(line => { alreadyReturned[line.itemId] = (alreadyReturned[line.itemId] || 0) + line.qtyMilli; }));
    const requested = {};
    draft.lines.forEach(line => { requested[line.itemId] = (requested[line.itemId] || 0) + line.qtyMilli; });
    for (const [itemId, qty] of Object.entries(requested)) {
      const originalQty = sum(source.lines.filter(x => x.itemId === itemId), x => x.qtyMilli);
      if ((alreadyReturned[itemId] || 0) + qty > originalQty) throw new Error('Return quantity cannot exceed the quantity on the original bill.');
    }
  }
  const date = draft.date || todayISO();
  const party = state.parties.find(x=>x.id===draft.partyId);
  const placeStateCode = draft.placeOfSupplyCode || party?.stateCode || state.business.stateCode;
  const isGst = !!state.business.gstRegistered && draft.type !== 'challan';
  const isReturn=draft.type==='sale_return'||draft.type==='purchase_return';
  const effectiveDiscount=draft.discountPaise==null&&isReturn?proportionalReturnDiscount(state,draft.sourceInvoiceId,draft.lines):draft.discountPaise;
  const effectiveRoundOff=draft.roundOffPaise==null&&isReturn?proportionalReturnRoundOff(state,draft.sourceInvoiceId,draft.lines):draft.roundOffPaise;
  const totals = calculateDocument(draft.lines, {
    type:draft.type, gstEnabled:isGst, discountPaise:effectiveDiscount,
    roundOffPaise:effectiveRoundOff, businessStateCode:state.business.stateCode,
    placeOfSupplyCode:placeStateCode
  });
  const payable = totals.totalPaise;
  let paid = Math.max(0, Number(draft.paidPaise)||0);
  if (draft.type==='estimate' || draft.type==='challan' || draft.type==='sale_return' || draft.type==='purchase_return') paid=0;
  if (paid > payable) throw new Error('Amount received cannot be greater than the bill total.');
  const doc = {
    id:id('doc'), type:draft.type, number:makeInvoiceNumber(state,draft.type,date), date,
    dueDate:draft.dueDate||'', partyId:draft.partyId||'', partyName:party?.name||'Cash Customer',
    partyGstin:party?.gstin||'', partyState:party?.state||'', placeOfSupplyCode:placeStateCode,
    lines:totals.lines.map(l=>({...l, itemName:l.description||state.items.find(i=>i.id===l.itemId)?.name||'Item'})),
    subtotalPaise:totals.subtotalPaise, discountPaise:totals.discountPaise, taxablePaise:totals.taxablePaise,
    cgstPaise:totals.cgstPaise, sgstPaise:totals.sgstPaise, igstPaise:totals.igstPaise,
    totalTaxPaise:totals.totalTaxPaise, roundOffPaise:totals.roundOffPaise, totalPaise:payable,
    paidPaise:paid, paymentMode:draft.paymentMode||'cash', notes:draft.notes||'', billColor:draft.billColor||state.business.billColor,
    sourceInvoiceId:draft.sourceInvoiceId||'', convertedToId:'', returnAppliedPaise:0, returnCreditPaise:0,
    createdAt:new Date().toISOString(), customFields:draft.customFields||{}
  };
  if (draft.type==='sale_return' || draft.type==='purchase_return') {
    const targets = draft.type==='sale_return' ? ['sale'] : ['purchase'];
    let remainder = payable;
    const originalDocs = state.invoices.filter(x=>x.partyId===doc.partyId && targets.includes(x.type)).sort((a,b)=>((a.id===draft.sourceInvoiceId?0:1)-(b.id===draft.sourceInvoiceId?0:1))||(a.date||'').localeCompare(b.date||'')||(a.createdAt||'').localeCompare(b.createdAt||''));
    const allocations = [];
    for (const original of originalDocs) {
      const available = Math.max(0, (original.totalPaise||0) - (original.paidPaise||0) - (original.returnAppliedPaise||0));
      const used = Math.min(remainder, available);
      if (used) { original.returnAppliedPaise = (original.returnAppliedPaise||0) + used; allocations.push({invoiceId:original.id,amountPaise:used}); remainder -= used; }
      if (!remainder) break;
    }
    doc.settlements = allocations;
    doc.returnAppliedPaise = sum(allocations,a=>a.amountPaise);
    doc.returnCreditPaise = remainder;
  } else if (paid > 0) {
    // Record the payment as a separate event so the cash/bank book can be reconstructed.
    state.payments.push({ id:id('pay'), direction:draft.type==='purchase'?'out':'in', partyId:doc.partyId, date, amountPaise:paid, mode:doc.paymentMode, reference:doc.number, allocations:[{invoiceId:doc.id,amountPaise:paid}], source:'invoice' });
  }
  if (draft.type==='sale' || draft.type==='purchase' || draft.type==='estimate' || draft.type==='sale_return' || draft.type==='purchase_return' || draft.type==='challan') {
    state.invoices.push(doc);
  }
  if (draft.type==='sale' || draft.type==='challan' || draft.type==='purchase_return') {
    doc.lines.forEach(l=>{if(l.stockTracked!==false)adjustStock(state,l.itemId,-Math.abs(l.qtyMilli),draft.type,doc.id,date);});
  } else if (draft.type==='purchase' || draft.type==='sale_return') {
    doc.lines.forEach(l=>{if(l.stockTracked!==false)adjustStock(state,l.itemId,Math.abs(l.qtyMilli),draft.type,doc.id,date);});
  }
  if (draft.type==='estimate' && draft.convertFromId) {
    const original=state.invoices.find(x=>x.id===draft.convertFromId); if(original)original.convertedToId=doc.id;
  }
  if (draft.sourceInvoiceId) {
    const source=state.invoices.find(x=>x.id===draft.sourceInvoiceId); if(source && draft.type==='sale_return') source.hasReturn=true;
  }
  return doc;
}

export function convertEstimate(state, estimateId) {
  const estimate=state.invoices.find(x=>x.id===estimateId && x.type==='estimate');
  if(!estimate) throw new Error('Estimate not found.');
  if(estimate.convertedToId) throw new Error('This estimate has already been converted.');
  const sale=saveDocument(state,{ type:'sale', date:todayISO(), dueDate:estimate.dueDate, partyId:estimate.partyId, placeOfSupplyCode:estimate.placeOfSupplyCode, lines:estimate.lines.map(l=>({itemId:l.itemId,description:l.itemName||l.description,qtyMilli:l.qtyMilli,ratePaise:l.ratePaise,discountPct:l.discountPct||0,gstRateBp:l.taxRateBp||l.gstRateBp||0,taxInclusive:!!l.taxInclusive,costPaise:l.costPaise||0,unit:l.unit||'pcs',hsn:l.hsn||'',stockTracked:l.stockTracked!==false})), discountPaise:estimate.discountPaise||0, roundOffPaise:estimate.roundOffPaise||0, customFields:estimate.customFields||{}, notes:estimate.notes, billColor:estimate.billColor, convertFromId:estimate.id });
  estimate.convertedToId=sale.id;
  return sale;
}

export function recordPayment(state, {direction, partyId, date=todayISO(), amountPaise, mode='cash', reference='', note=''}) {
  const party=state.parties.find(p=>p.id===partyId);
  if(!party) throw new Error('Select a customer or supplier.');
  const amount=Math.round(Number(amountPaise)||0);
  if(amount<=0) throw new Error('Enter an amount greater than zero.');
  if(direction!=='in' && direction!=='out') throw new Error('Choose a valid payment direction.');
  const expectedDirection=party.type==='supplier'?'out':'in';
  if(direction!==expectedDirection) throw new Error('Payment direction does not match this party type.');
  const targets=partyDocTypes(party.type);
  const allocation=allocateAgainstOldest(state,partyId,amount,targets);
  const payment={id:id('pay'),direction,partyId,date,amountPaise:amount,mode,reference,note,allocations:allocation.allocations,advancePaise:allocation.remainderPaise,source:'manual'};
  state.payments.push(payment);
  return payment;
}

export function addExpense(state, data) {
  const amount=Math.round(Number(data.amountPaise)||0); if(amount<=0)throw new Error('Enter an expense amount.');
  const expense={id:id('exp'),date:data.date||todayISO(),category:data.category||'Other',amountPaise:amount,mode:data.mode||'cash',note:data.note||''};
  state.expenses.push(expense); return expense;
}
export function addCapitalEntry(state, data) {
  const amount=Math.round(Number(data.amountPaise)||0); if(amount<=0)throw new Error('Enter an amount greater than zero.');
  if(data.kind==='loan_repaid'){
    const owed=sum(state.capital.filter(x=>x.kind==='loan_received'&&x.lender===data.lender),x=>x.amountPaise)-sum(state.capital.filter(x=>x.kind==='loan_repaid'&&x.lender===data.lender),x=>x.amountPaise);
    if(amount>owed)throw new Error('Repayment cannot exceed the outstanding loan.');
  }
  const entry={id:id('cap'),date:data.date||todayISO(),kind:data.kind,lender:data.lender||'',amountPaise:amount,mode:data.mode||'cash',note:data.note||''}; state.capital.push(entry); return entry;
}
export function adjustItemStock(state,itemId,qtyMilli,reason='adjustment',date=todayISO()){
  const item=state.items.find(x=>x.id===itemId); if(!item)throw new Error('Item not found.');
  if(item.stockTracked===false)throw new Error('Stock is not tracked for this service.');
  const qty=Math.round(Number(qtyMilli)||0); if(!qty)throw new Error('Enter a stock change.');
  adjustStock(state,itemId,qty,reason,id('adj'),date); return item;
}

export function partyBalance(state, partyId) {
  const party=state.parties.find(x=>x.id===partyId); if(!party)return 0;
  const targets=partyDocTypes(party.type);
  let balance=Number(party.openingBalancePaise)||0;
  for(const doc of state.invoices.filter(x=>x.partyId===partyId && targets.includes(x.type))) balance += (doc.totalPaise||0)-(doc.paidPaise||0)-(doc.returnAppliedPaise||0);
  const advance=sum(state.payments.filter(x=>x.partyId===partyId),x=>x.advancePaise||0);
  const returnsCredit=sum(state.invoices.filter(x=>x.partyId===partyId && (x.type==='sale_return'||x.type==='purchase_return')),x=>x.returnCreditPaise||0);
  return balance - advance - returnsCredit;
}

export function cashBankBalances(state, throughDate=todayISO()) {
  let cash=state.cashOpening?.cashPaise||0, bank=state.cashOpening?.bankPaise||0;
  const events=[];
  const fromDate=state.cashOpening?.set?state.cashOpening.date:'0000-00-00';
  for(const p of state.payments){if(p.date>throughDate||p.date<fromDate)continue;events.push({date:p.date,mode:p.mode,amount:(p.direction==='in'?1:-1)*p.amountPaise});}
  for(const e of state.expenses){if(e.date<=throughDate&&e.date>=fromDate)events.push({date:e.date,mode:e.mode,amount:-e.amountPaise});}
  for(const c of state.capital){if(c.date>throughDate||c.date<fromDate)continue;const sign=(c.kind==='loan_received'||c.kind==='own_added')?1:-1;events.push({date:c.date,mode:c.mode,amount:sign*c.amountPaise});}
  for(const t of state.cashTransfers||[]){if(t.date>throughDate||t.date<fromDate)continue;events.push({date:t.date,mode:'cash',amount:t.direction==='cash_to_bank'?-t.amountPaise:t.amountPaise},{date:t.date,mode:'bank',amount:t.direction==='cash_to_bank'?t.amountPaise:-t.amountPaise});}
  for(const c of state.cashCounts||[]){if(c.date>throughDate||c.date<fromDate)continue;events.push({date:c.date,mode:'cash',amount:c.differencePaise});}
  events.sort((a,b)=>a.date.localeCompare(b.date));
  for(const e of events){if(e.mode==='cash')cash+=e.amount;else bank+=e.amount;}
  return {cashPaise:cash,bankPaise:bank};
}

export function stockSummary(state) {
  return state.items.map(item=>({item,stockMilli:item.stockMilli||0,stockValuePaise:Math.round((item.stockMilli||0)*(item.purchasePricePaise||0)/1000),low:item.stockTracked!==false && (item.stockMilli||0)<=(item.lowStockMilli||0)}));
}
export function overdueInvoices(state, date=todayISO()) {
  return state.invoices.filter(x=>x.type==='sale' && x.dueDate && x.dueDate<date && (x.totalPaise-x.paidPaise-x.returnAppliedPaise)>0);
}
export function topSellingItems(state, fromDate) {
  const sold={};
  state.invoices.filter(x=>(x.type==='sale'||x.type==='sale_return') && x.date>=fromDate).forEach(doc=>{const sign=doc.type==='sale_return'?-1:1;doc.lines.forEach(line=>{sold[line.itemId]=(sold[line.itemId]||0)+sign*line.qtyMilli;});});
  return Object.entries(sold).map(([itemId,qtyMilli])=>({item:state.items.find(i=>i.id===itemId),qtyMilli})).filter(x=>x.item&&x.qtyMilli>0).sort((a,b)=>b.qtyMilli-a.qtyMilli).slice(0,5);
}
export function documentLabel(type) { return ({sale:'Sale invoice',purchase:'Purchase bill',estimate:'Estimate',sale_return:'Sales return',purchase_return:'Purchase return',challan:'Delivery challan'})[type]||'Document'; }
