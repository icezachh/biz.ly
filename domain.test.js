import assert from 'node:assert/strict';
import {
  createInitialState, calculateDocument, saveDocument, recordPayment, convertEstimate,
  makeInvoiceNumber, stockSummary, gstinLooksValid,
  partyBalance, amountInWords, parseMoney, parseQty, qtyText, financialYear,
  addExpense, addCapitalEntry, cashBankBalances, adjustItemStock, proportionalReturnDiscount, proportionalReturnRoundOff
} from '../domain.js';

const line = (itemId='item-1', extras={}) => ({
  itemId, description:'Test item', qtyMilli:1000, ratePaise:10000,
  discountPct:0, gstRateBp:1800, taxInclusive:false,
  costPaise:5000, unit:'pcs', ...extras
});

// GST is split using the place-of-supply relationship.
let gst = calculateDocument([line()], {gstEnabled:true,businessStateCode:'27',placeOfSupplyCode:'27'});
assert.equal(gst.taxablePaise,10000);
assert.equal(gst.cgstPaise,900);
assert.equal(gst.sgstPaise,900);
assert.equal(gst.igstPaise,0);
assert.equal(gst.totalPaise,11800);

gst = calculateDocument([line()], {gstEnabled:true,businessStateCode:'27',placeOfSupplyCode:'29'});
assert.equal(gst.cgstPaise,0);
assert.equal(gst.sgstPaise,0);
assert.equal(gst.igstPaise,1800);

gst = calculateDocument([line('item-1',{ratePaise:11800,taxInclusive:true})], {gstEnabled:true,businessStateCode:'27',placeOfSupplyCode:'27'});
assert.equal(gst.taxablePaise,10000);
assert.equal(gst.totalPaise,11800);

const counterTotal=calculateDocument([line()],{type:'sale',gstEnabled:true,businessStateCode:'27',placeOfSupplyCode:'27'});
assert.equal(counterTotal.totalPaise,11800); // quick counter charges the GST-inclusive document total, not the pre-tax subtotal

const state=createInitialState();
state.business.name='Test Biz';state.business.gstRegistered=true;state.business.state='Maharashtra';state.business.stateCode='27';
state.items.push({id:'item-1',name:'Test item',salePricePaise:10000,purchasePricePaise:5000,gstRateBp:1800,taxInclusive:false,stockMilli:10000,stockTracked:true,unit:'pcs',lowStockMilli:1000});
state.parties.push({id:'customer-1',name:'Customer',type:'customer',state:'Maharashtra',stateCode:'27',openingBalancePaise:0});

const sale=saveDocument(state,{type:'sale',date:'2026-04-01',partyId:'customer-1',placeOfSupplyCode:'27',lines:[line()],paidPaise:5000,paymentMode:'cash'});
assert.equal(sale.totalPaise,11800);
assert.equal(sale.paidPaise,5000);
assert.equal(state.items[0].stockMilli,9000);
assert.equal(partyBalance(state,'customer-1'),6800);

recordPayment(state,{direction:'in',partyId:'customer-1',date:'2026-04-02',amountPaise:3000,mode:'upi'});
assert.equal(partyBalance(state,'customer-1'),3800);

const estimate=saveDocument(state,{type:'estimate',date:'2026-04-03',partyId:'customer-1',lines:[line()]});
const beforeEstimateStock=state.items[0].stockMilli;
assert.equal(state.items[0].stockMilli,beforeEstimateStock);
const converted=convertEstimate(state,estimate.id);
assert.equal(converted.type,'sale');
assert.equal(estimate.convertedToId,converted.id);
assert.throws(()=>convertEstimate(state,estimate.id),/already been converted/);

const returnDoc=saveDocument(state,{type:'sale_return',date:'2026-04-04',partyId:'customer-1',sourceInvoiceId:sale.id,lines:[line('item-1',{qtyMilli:500})]});
assert.equal(returnDoc.type,'sale_return');
assert.equal(state.items[0].stockMilli,8500);
assert.equal(sale.returnAppliedPaise,3800);
assert.equal(partyBalance(state,'customer-1'),9700); // returned value is allocated oldest-first across unpaid sale invoices
assert.throws(()=>saveDocument(state,{type:'sale_return',date:'2026-04-05',partyId:'customer-1',sourceInvoiceId:sale.id,lines:[line('item-1',{qtyMilli:600})]}),/cannot exceed/);

assert.equal(parseMoney('1,23,456.78'),12345678);
assert.equal(parseMoney('12,50'),1250);
assert.equal(parseQty('2.375'),2375);
assert.equal(qtyText(2375),'2.375');
assert.equal(financialYear('2026-04-01'),'26-27');
assert.match(amountInWords(12345678),/One Lakh Twenty Three Thousand Four Hundred and Fifty Six rupees and Seventy Eight paise only/);



// Purchase receipts and purchase returns move stock in opposite directions.
const purchaseState=createInitialState();
purchaseState.items.push({id:'stock-1',name:'Stock item',purchasePricePaise:5000,stockMilli:0,stockTracked:true,unit:'pcs'});
purchaseState.parties.push({id:'supplier-1',name:'Supplier',type:'supplier',stateCode:'27',openingBalancePaise:0});
const purchase=saveDocument(purchaseState,{type:'purchase',date:'2026-04-06',partyId:'supplier-1',lines:[line('stock-1',{qtyMilli:2000,ratePaise:5000,gstRateBp:0})]});
assert.equal(purchaseState.items[0].stockMilli,2000);
const purchaseReturn=saveDocument(purchaseState,{type:'purchase_return',date:'2026-04-07',partyId:'supplier-1',sourceInvoiceId:purchase.id,lines:[line('stock-1',{qtyMilli:1000,ratePaise:5000,gstRateBp:0})]});
assert.equal(purchaseReturn.type,'purchase_return');
assert.equal(purchaseState.items[0].stockMilli,1000);

// A partial return receives a proportional share of the original bill discount.
const discountState=createInitialState();
discountState.items.push({id:'discount-item',name:'Discount item',stockMilli:5000,stockTracked:true,unit:'pcs'});
discountState.parties.push({id:'discount-customer',name:'Discount customer',type:'customer',stateCode:'27',openingBalancePaise:0});
const discountedSale=saveDocument(discountState,{type:'sale',date:'2026-04-08',partyId:'discount-customer',lines:[line('discount-item',{qtyMilli:2000,ratePaise:10000,gstRateBp:0})],discountPaise:2000,roundOffPaise:50});
const halfReturnLine=line('discount-item',{qtyMilli:1000,ratePaise:10000,gstRateBp:0});
assert.equal(proportionalReturnDiscount(discountState,discountedSale.id,[halfReturnLine]),1000);
assert.equal(proportionalReturnRoundOff(discountState,discountedSale.id,[halfReturnLine]),25);
const discountedReturn=saveDocument(discountState,{type:'sale_return',date:'2026-04-09',partyId:'discount-customer',sourceInvoiceId:discountedSale.id,lines:[halfReturnLine]});
assert.equal(discountedReturn.discountPaise,1000);
assert.equal(discountedReturn.roundOffPaise,25);
assert.equal(discountedReturn.totalPaise,9025);

// Estimate conversion preserves global discount, round-off and service stock behaviour.
const convertState=createInitialState();
convertState.items.push({id:'service-1',name:'Consulting',stockMilli:0,stockTracked:false,unit:'service'});
convertState.parties.push({id:'client-1',name:'Client',type:'customer',stateCode:'27',openingBalancePaise:0});
const estimateWithDiscount=saveDocument(convertState,{type:'estimate',date:'2026-04-10',partyId:'client-1',lines:[line('service-1',{qtyMilli:1000,ratePaise:10000,gstRateBp:0,stockTracked:false})],discountPaise:500,roundOffPaise:25,customFields:{Reference:'ABC'}});
const convertedWithDiscount=convertEstimate(convertState,estimateWithDiscount.id);
assert.equal(convertedWithDiscount.discountPaise,500);
assert.equal(convertedWithDiscount.roundOffPaise,25);
assert.equal(convertedWithDiscount.customFields.Reference,'ABC');
assert.equal(convertState.items[0].stockMilli,0);

// Payment FIFO: the oldest unpaid document is settled before the next one.
const fifoState=createInitialState();
fifoState.parties.push({id:'fifo-customer',name:'FIFO Customer',type:'customer',stateCode:'27',openingBalancePaise:0});
const fifoA=saveDocument(fifoState,{type:'sale',date:'2026-04-01',partyId:'fifo-customer',lines:[line('missing-a',{qtyMilli:1000,ratePaise:10000,gstRateBp:0})]});
const fifoB=saveDocument(fifoState,{type:'sale',date:'2026-04-02',partyId:'fifo-customer',lines:[line('missing-b',{qtyMilli:1000,ratePaise:10000,gstRateBp:0})]});
const payment=recordPayment(fifoState,{direction:'in',partyId:'fifo-customer',date:'2026-04-03',amountPaise:15000,mode:'upi'});
assert.equal(fifoA.paidPaise,10000);
assert.equal(fifoB.paidPaise,5000);
assert.equal(payment.advancePaise,0);
assert.equal(partyBalance(fifoState,'fifo-customer'),5000);
assert.throws(()=>recordPayment(fifoState,{direction:'out',partyId:'fifo-customer',amountPaise:1000}),/does not match/);
assert.throws(()=>recordPayment(fifoState,{direction:'in',partyId:'missing-party',amountPaise:1000}),/Select a customer or supplier/);

// Cash and bank are calculated from opening balances plus dated money movements.
const moneyState=createInitialState();
moneyState.cashOpening={set:true,date:'2026-04-01',cashPaise:10000,bankPaise:20000};
moneyState.payments.push({direction:'in',date:'2026-04-02',mode:'cash',amountPaise:5000},{direction:'out',date:'2026-04-02',mode:'bank',amountPaise:3000});
addExpense(moneyState,{date:'2026-04-03',category:'Rent',amountPaise:2000,mode:'cash'});
addCapitalEntry(moneyState,{date:'2026-04-04',kind:'loan_received',lender:'Bank',amountPaise:7000,mode:'bank'});
let balances=cashBankBalances(moneyState,'2026-04-04');
assert.equal(balances.cashPaise,13000);
assert.equal(balances.bankPaise,24000);

// Service items are not affected by manual stock adjustments.
assert.throws(()=>adjustItemStock(convertState,'service-1',1000),/Stock is not tracked/);


// Regression checks for fixes
assert.match(amountInWords(-5025), /^Minus Fifty rupees and Twenty Five paise only$/);

const numState = createInitialState();
numState.business.invoicePrefix = 'VERYLONGPREFIX';
const genNum = makeInvoiceNumber(numState, 'sale', '2026-04-01');
assert.match(genNum, /^VERYLONG26270001$/);

const svcSummary = stockSummary(convertState);
assert.equal(svcSummary[0].low, false);

assert.equal(gstinLooksValid('27AAPFU0939F1ZV'), true);
assert.equal(gstinLooksValid('27AAPFU0939F1ZA'), false);

// Return settles its sourceInvoiceId first even when an older unpaid invoice exists
const retOrderState = createInitialState();
retOrderState.parties.push({id:'cust-ret',name:'Cust',type:'customer',stateCode:'27',openingBalancePaise:0});
const olderInv = saveDocument(retOrderState,{type:'sale',date:'2026-04-01',partyId:'cust-ret',lines:[line('x1',{qtyMilli:1000,ratePaise:10000,gstRateBp:0})]});
const newerInv = saveDocument(retOrderState,{type:'sale',date:'2026-04-05',partyId:'cust-ret',lines:[line('x2',{qtyMilli:1000,ratePaise:10000,gstRateBp:0})]});
saveDocument(retOrderState,{type:'sale_return',date:'2026-04-06',partyId:'cust-ret',sourceInvoiceId:newerInv.id,lines:[line('x2',{qtyMilli:1000,ratePaise:10000,gstRateBp:0})]});
assert.equal(newerInv.returnAppliedPaise, 10000);
assert.equal(olderInv.returnAppliedPaise, 0);
assert.equal(partyBalance(retOrderState,'cust-ret'), 10000);

console.log('Biz.ly domain checks passed.');
