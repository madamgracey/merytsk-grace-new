
(function(){
"use strict";

if(window.MerrytaskActivationV1)return;

const root=document.getElementById("merrytask-activation");
if(!root)return;

const API="https://merytsk-grace.vercel.app";

const ACCOUNT_KEY="merrytask_demo_account_v1";
const ACTIVATION_PREFIX="merrytask_activation_v1_";
const REGISTRATION_KEY="merrytask_pending_registration_v1";
const SESSION_KEY="merrytask_session_token_v1";
const ACTIVE_PACKAGE_KEY="merrytask_active_package_v1";

const dashboard=document.getElementById("merrytask-dashboard");
const packageStage=root.querySelector(".mta-package-stage");
const paymentStage=root.querySelector(".mta-payment-stage");

const PACKAGES=[
{id:"creator",name:"Creator",subtitle:"Premium Package",price:20500,badge:"TOP PACKAGE",benefits:["Instant Withdrawal","Daily Earnings 14,000","3Million Reward Box","Weekly Bonus ₦50,000"]},
{id:"master",name:"Master",subtitle:"Advanced Package",price:15500,badge:"POPULAR",benefits:["Instant Withdrawal","Daily Earnings 9,000","1Million Reward Box","Weekly Bonus ₦30,000"]},
{id:"director",name:"Director",subtitle:"Professional Package",price:10500,badge:"",benefits:["Daily Earnings 4,000","600k Reward Box","Weekly Bonus ₦10,000"]},
{id:"novice",name:"Novice",subtitle:"Starter Package",price:5500,badge:"",benefits:["Daily Earnings 1,900","No Reward Box","Weekly Bonus ₦3,000"]},
{id:"trial",name:"Trial",subtitle:"Entry Package",price:3500,badge:"",benefits:["Daily Earnings 900","No Reward Box","You can Upgrade","No Weekly Bonus"]}
];

let selectedPackage=null;
let pending=false;
let creatingPayment=false;
let verifying=false;
let pollTimer=null;
let feesLoaded=false;
let backendCheckPromise=null;
let backendCheckPromiseKey="";
let gateRefreshPromise=null;
let gateRefreshQueued=false;
let accountVersion=0;
let activePaymentMethod=null;

function readJSON(key){
try{
const value=JSON.parse(localStorage.getItem(key)||"{}");
return value&&typeof value==="object"?value:{};
}catch(error){
return {};
}
}

function getAccount(){
return readJSON(ACCOUNT_KEY);
}

function getRegistration(){
return readJSON(REGISTRATION_KEY);
}

function getSignupData(){
const data=getRegistration();

return {
firstName:String(data.firstName||"").trim(),
lastName:String(data.lastName||"").trim(),
fullName:String(data.fullName||(
String(data.firstName||"").trim()+" "+
String(data.lastName||"").trim()
)).trim(),
email:String(data.email||"").trim().toLowerCase(),
phone:String(data.phone||"").trim(),
country:String(data.country||"").trim(),
countryCode:String(data.countryCode||"").trim(),
username:String(data.username||"").trim(),
password:String(data.password||""),
referredBy:String(data.referredBy||"").trim()
};
}

function getEmail(){
return String(getAccount().email||getSignupData().email||"")
.trim().toLowerCase();
}

function getToken(){
const raw=localStorage.getItem(SESSION_KEY)||"";

if(!raw)return "";

try{
const parsed=JSON.parse(raw);

if(typeof parsed==="string")return parsed;
if(parsed&&typeof parsed.token==="string")return parsed.token;

}catch(error){}

return raw.trim();
}

function createSecureToken(bytes){
const array=new Uint8Array(bytes);

if(!window.crypto||!window.crypto.getRandomValues){
throw new Error("Secure browser storage is unavailable. Please use an updated browser.");
}

window.crypto.getRandomValues(array);

return Array.from(array)
.map(value=>value.toString(16).padStart(2,"0"))
.join("");
}

function ensureRegistrationIdentifiers(){
const registration=getRegistration();
const email=getEmail();

if(!email)return null;

if(
registration.email&&
String(registration.email).trim().toLowerCase()!==email
){
return null;
}

let registrationId=String(registration.registrationId||"").trim();
let registrationToken=String(registration.registrationToken||"").trim();

try{

if(!registrationId){
registrationId="reg_"+createSecureToken(16);
}

if(!registrationToken){
registrationToken=createSecureToken(32);
}

const updated={
...registration,
...getSignupData(),
registrationId,
registrationToken,
email,
createdAt:registration.createdAt||new Date().toISOString()
};

localStorage.setItem(REGISTRATION_KEY,JSON.stringify(updated));

return updated;

}catch(error){
console.error("Merrytask registration identifier error:",error);
return null;
}
}

function activationKey(){
const id=getEmail().replace(/[^a-z0-9]/g,"_");
return id?ACTIVATION_PREFIX+id:"";
}

function getActivation(){
const key=activationKey();
return key?readJSON(key):{};
}

function saveActivation(state){
const key=activationKey();
if(!key)return false;

try{
localStorage.setItem(key,JSON.stringify(state));
return true;
}catch(error){
console.error("Merrytask activation storage error:",error);
return false;
}
}

function money(value){
return "₦"+Number(value).toLocaleString("en-NG");
}

function getPackage(id){
return PACKAGES.find(item=>item.id===String(id||"").toLowerCase());
}

function setMessage(value){
const element=root.querySelector("#mta-wait-message");
if(element)element.textContent=value||"";
}

function setButton(text,disabled){
const button=root.querySelector("#mta-paid-btn");

if(button){
button.textContent=text;
button.disabled=!!disabled;
}
}

function getPaymentMethodLabel(method){
if(method==="dynamic_paga"||method==="dynamicPaga")return "Dynamic Paga";
if(method==="checkout"||method==="movantraCheckout")return "Movantra Checkout";
return "Payment Provider";
}

function getPaymentMethodFromSettings(settings){
const methods=settings&&settings.paymentMethods||{};

const enabled=[
"dynamicPaga",
"virtualPaga",
"dynamicPalmpay",
"movantraCheckout"
].filter(key=>methods[key]===true);

return enabled.length===1?enabled[0]:null;
}

function stopPolling(){
if(pollTimer){
clearInterval(pollTimer);
pollTimer=null;
}
}

/* DASHBOARD ACTIVATION SYNCHRONIZATION */

function syncDashboardActivation(active){
const C=window.MerrytaskDashboardCoreV1;

if(!C)return;

C.activationState=active?"active":"inactive";
C.activationVerified=true;
}

/* LOAD ADMIN SETTINGS */

async function loadActivationFees(){
try{

const response=await fetch(API+"/api/admin-settings",{
method:"GET",
headers:{"Accept":"application/json"},
cache:"no-store"
});

const data=await response.json().catch(()=>({}));

if(!response.ok||!data.success){
throw new Error(data.message||"Unable to load activation settings.");
}

const settings=data.settings||{};
const fees=settings.activationFees;

activePaymentMethod=getPaymentMethodFromSettings(settings);

if(!fees||typeof fees!=="object"){
throw new Error("Activation fee settings are missing.");
}

let updated=0;

PACKAGES.forEach(item=>{
const amount=Number(fees[item.id]);

if(Number.isFinite(amount)&&amount>0){
item.price=amount;
updated++;
}
});

if(!updated){
throw new Error("No valid activation fees were returned.");
}

feesLoaded=true;
renderPackages();

if(selectedPackage&&!getActivation().payment){
selectedPackage=getPackage(selectedPackage.id);
}

return true;

}catch(error){
console.error("Merrytask activation settings error:",error);
feesLoaded=false;
return false;
}
}

/* PACKAGE SYNCHRONIZATION */

function syncEarnPackage(state){
const id=String(state&&state.packageId||"").toLowerCase().trim();

if(!["creator","master","director","novice","trial"].includes(id)){
localStorage.removeItem(ACTIVE_PACKAGE_KEY);
return;
}

localStorage.setItem(ACTIVE_PACKAGE_KEY,id);

window.dispatchEvent(new CustomEvent("merrytask:package-updated",{
detail:{
packageId:id,
packageName:state.packageName||getPackage(id)?.name||id
}
}));
}

function syncTheme(){
const dark=
(dashboard&&dashboard.classList.contains("ld-dark"))||
document.documentElement.getAttribute("data-merrytask-theme")==="dark";

root.classList.toggle("mta-dark",dark);
}

window.addEventListener("liora:theme-changed",syncTheme);
window.addEventListener("merrytask:theme-changed",syncTheme);

/* PACKAGE DISPLAY */

function renderPackages(){
const container=root.querySelector("#mta-packages");
if(!container)return;

container.innerHTML=PACKAGES.map(item=>`
<article class="mta-package">
<div class="mta-package-header">
<div>
<h2>${item.name}</h2>
<span class="mta-package-subtitle">${item.subtitle}</span>
</div>
${item.badge?`<span class="mta-package-badge">${item.badge}</span>`:""}
</div>
<div class="mta-package-divider"></div>
<div class="mta-package-price"><small>₦</small>${item.price.toLocaleString("en-NG")}</div>
<ul class="mta-benefits">
${item.benefits.map(benefit=>`
<li>
<span class="mta-benefit-check">✓</span>
<span>${benefit}</span>
</li>
`).join("")}
</ul>
<button type="button" class="mta-choose-btn" data-package="${item.id}">
CHOOSE PACKAGE
</button>
</article>
`).join("");
}

/* PAYMENT DISPLAY */

function showPayment(item){
if(!item)return;

selectedPackage=item;

const state=getActivation();
const payment=state.payment||{};
const amount=Number(state.amount||payment.amount||item.price);
const method=payment.payment_method||state.paymentMethod||activePaymentMethod;

packageStage.hidden=true;
paymentStage.hidden=false;

root.querySelector("#mta-selected-name").textContent=item.name;
root.querySelector("#mta-selected-amount").textContent=money(amount);
root.querySelector("#mta-transfer-amount").textContent=money(amount);

root.querySelector("#mta-account-number").textContent=
payment.account_number||"Generating...";

root.querySelector("#mta-account-name").textContent=
payment.account_name||"Please wait...";

root.querySelector("#mta-bank-name").textContent=
payment.bank_name||getPaymentMethodLabel(method);

root.querySelector("#mta-payment-status").textContent=
pending?"AWAITING VERIFICATION":"AWAITING PAYMENT";

setButton("I HAVE MADE PAYMENT",creatingPayment||!payment.paymentId);

setMessage(
!payment.paymentId&&!creatingPayment
?"Payment details are not available. Please select your package again."
:pending
?"After making your transfer, tap the button below to verify your payment."
:"Transfer the exact amount to the account details displayed above."
);

root.querySelector(".mta-shell").scrollTop=0;
}

function showPackages(){
selectedPackage=null;
pending=false;
creatingPayment=false;

paymentStage.hidden=true;
packageStage.hidden=false;

root.querySelector(".mta-shell").scrollTop=0;
}

/* ACTIVATION GATE */

function notifyGate(locked){
window.dispatchEvent(new CustomEvent("merrytask:activation-lock",{
detail:{locked:!!locked}
}));
}

function showActivationContent(){
root.hidden=false;
syncTheme();
notifyGate(true);
}

function showNormalDashboardContent(){
root.hidden=true;
notifyGate(false);
}

/* ACCOUNT STATE HELPERS */

function accountIsActivated(account,state){
return !!(
(account&&(
account.activated===true||
account.status==="active"||
account.status==="activated"
))||
(state&&state.activated===true)
);
}

/*
 * Render the activation page synchronously.
 * Do not wait for a backend request before showing it.
 */

function displayCurrentActivation(){
const email=getEmail();

if(!email)return false;

const account=getAccount();
const state=getActivation();

if(accountIsActivated(account,state)){
return false;
}

syncDashboardActivation(false);
showActivationContent();

if(state.packageId&&state.payment&&state.payment.paymentId){
const item=getPackage(state.packageId);

if(item){
showPayment(item);
}else{
showPackages();
}
}else{
showPackages();
}

return true;
}

/* RESTORE ACCOUNT FROM BACKEND */

function saveBackendAccount(user,expectedEmail){
const email=String(user.email||"").trim().toLowerCase();

if(!email||email!==expectedEmail||email!==getEmail())return false;

const old=getAccount();

const account={
...old,
id:user.id||old.id||"",
firstName:user.firstName||old.firstName||"",
lastName:user.lastName||old.lastName||"",
fullName:user.fullName||user.name||old.fullName||"",
name:user.name||user.fullName||old.name||"",
email,
phone:user.phone||old.phone||"",
username:user.username||old.username||"",
country:user.country||old.country||"",
countryCode:user.countryCode||old.countryCode||"",
status:user.status||"",
activated:user.activated===true||user.status==="active",
packageId:user.packageId||"",
activationAmount:Number(user.activationAmount)||0,
activatedAt:user.activatedAt||null,
referredBy:user.referredBy||old.referredBy||""
};

localStorage.setItem(ACCOUNT_KEY,JSON.stringify(account));
return account;
}

function markActivated(user,expectedEmail){
if(expectedEmail&&getEmail()!==expectedEmail)return null;

const packageId=String(user.packageId||"").toLowerCase();
const item=getPackage(packageId);
const current=getActivation();

const restored={
...current,
activated:true,
status:"activated",
packageId,
packageName:item?item.name:(current.packageName||packageId),
amount:Number(user.activationAmount)||Number(current.amount)||0,
activatedAt:user.activatedAt||current.activatedAt||new Date().toISOString()
};

saveActivation(restored);
syncEarnPackage(restored);

if(item)selectedPackage=item;

pending=false;
stopPolling();

syncDashboardActivation(true);
showNormalDashboardContent();

return restored;
}

async function restoreActivationFromBackend(){
const token=getToken();
const email=getEmail();

if(!token||!email)return {status:"no-session"};

const requestKey=email+"|"+token;

if(backendCheckPromise&&backendCheckPromiseKey===requestKey){
return backendCheckPromise;
}

backendCheckPromiseKey=requestKey;

const request=(async()=>{
try{

const response=await fetch(API+"/api/balances",{
method:"GET",
headers:{
"Accept":"application/json",
"Authorization":"Bearer "+token
},
cache:"no-store"
});

const data=await response.json().catch(()=>({}));

if(getEmail()!==email||getToken()!==token){
return {status:"stale"};
}

if(response.status===401){
return {status:"unauthorized"};
}

if(!response.ok||!data.success||!data.user){
return {status:"error"};
}

const user=data.user;

if(String(user.email||"").trim().toLowerCase()!==email){
console.error("Merrytask account email mismatch.");
return {status:"error"};
}

const account=saveBackendAccount(user,email);
if(!account)return {status:"stale"};

const activated=user.activated===true||user.status==="active";

if(activated){

const restored=markActivated(user,email);
if(!restored)return {status:"stale"};

window.dispatchEvent(new CustomEvent("merrytask:activation-restored",{
detail:{
email,
packageId:restored.packageId,
packageName:restored.packageName,
activatedAt:restored.activatedAt
}
}));

return {status:"active",user};
}

/* Only a valid authenticated backend response can mark inactive. */

if(getEmail()!==email)return {status:"stale"};

const previous=getActivation();
previous.activated=false;
previous.status="pending";
saveActivation(previous);

localStorage.removeItem(ACTIVE_PACKAGE_KEY);
syncDashboardActivation(false);

return {status:"inactive",user};

}catch(error){
console.error("Merrytask backend activation restore error:",error);
return {status:"error"};

}finally{
if(backendCheckPromise===request){
backendCheckPromise=null;
backendCheckPromiseKey="";
}
}
})();

backendCheckPromise=request;
return request;
}

/* REFRESH ACTIVATION GATE */

async function performRefreshGate(){
const email=getEmail();
const version=accountVersion;

if(!email){
root.hidden=true;
selectedPackage=null;
pending=false;
notifyGate(false);
return;
}

const account=getAccount();
const localState=getActivation();

if(accountIsActivated(account,localState)){
if(account.activated===true||account.status==="active"||account.status==="activated"){
markActivated(account,email);
}else{
syncDashboardActivation(true);
showNormalDashboardContent();
}
return;
}

/*
 * Important:
 * Show the package page before awaiting backend authentication.
 * This prevents the blank page during account changes.
 */

displayCurrentActivation();

const token=getToken();

if(token){

const result=await restoreActivationFromBackend();

/* An account switch happened while the request was running. */
if(version!==accountVersion||email!==getEmail()){
return;
}

if(result.status==="active")return;

if(result.status==="inactive"){
syncDashboardActivation(false);
}

/* Do not hide the activation page on session or network failure. */

if(
result.status==="error"||
result.status==="unauthorized"||
result.status==="no-session"||
result.status==="stale"
){

if(getActivation().activated===true){
syncDashboardActivation(true);
showNormalDashboardContent();
return;
}

syncDashboardActivation(false);
displayCurrentActivation();
}
}
}

/*
 * SINGLE-FLIGHT WITH QUEUED REFRESHES
 *
 * Events received during an existing refresh are queued.
 * They are no longer silently discarded.
 */

function refreshGate(){
gateRefreshQueued=true;

if(gateRefreshPromise)return gateRefreshPromise;

gateRefreshPromise=(async()=>{
do{
gateRefreshQueued=false;
await performRefreshGate();
}while(gateRefreshQueued);
})().finally(()=>{
gateRefreshPromise=null;

if(gateRefreshQueued){
refreshGate();
}
});

return gateRefreshPromise;
}

/*
 * Handle a new login/signup immediately.
 * This is deliberately synchronous so the activation page
 * appears without waiting for the backend or fee request.
 */

function handleAccountChange(){
accountVersion++;

const email=getEmail();

if(email){
const account=getAccount();
const state=getActivation();

if(!accountIsActivated(account,state)){
displayCurrentActivation();
}
}

refreshGate();
}

/* CREATE PAYMENT */

async function createPayment(item){
if(creatingPayment)return;

if(!feesLoaded){
setMessage("Loading the latest package prices...");

await loadActivationFees();

item=getPackage(item.id);

if(!feesLoaded||!item){
setMessage("Unable to load the latest activation settings. Please try again.");
return;
}
}

if(!activePaymentMethod){
setMessage("No payment method is currently enabled. Please contact support.");
return;
}

if(!["dynamicPaga","movantraCheckout"].includes(activePaymentMethod)){
setMessage("The selected payment method is not available yet. Please contact support.");
return;
}

const registration=ensureRegistrationIdentifiers();

if(!registration){
setMessage("Your saved signup details could not be found. Please return to signup and try again.");
return;
}

const signup=getSignupData();

if(
!signup.firstName||
!signup.lastName||
!signup.email||
!signup.phone||
!signup.username||
!signup.password
){
setMessage("Some signup details are missing. Please return to signup and complete the form again.");
return;
}

creatingPayment=true;
selectedPackage=item;

packageStage.hidden=true;
paymentStage.hidden=false;

root.querySelector("#mta-selected-name").textContent=item.name;
root.querySelector("#mta-selected-amount").textContent=money(item.price);
root.querySelector("#mta-transfer-amount").textContent=money(item.price);
root.querySelector("#mta-account-number").textContent="Generating...";
root.querySelector("#mta-account-name").textContent="Please wait...";
root.querySelector("#mta-bank-name").textContent="Processing...";
root.querySelector("#mta-payment-status").textContent="GENERATING PAYMENT";

setButton("PLEASE WAIT...",true);
setMessage("Generating your dedicated payment account...");

try{

const payload={
...signup,
registrationId:registration.registrationId,
registrationToken:registration.registrationToken,
packageId:item.id,
paymentMethod:activePaymentMethod
};

const response=await fetch(API+"/api/create-account",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify(payload)
});

const data=await response.json().catch(()=>({}));

if(!response.ok||!data.success){
throw new Error(data.message||"Unable to generate payment details.");
}

const amount=Number(data.amount);

if(!Number.isFinite(amount)||amount<=0){
throw new Error("The backend returned an invalid activation amount.");
}

item.price=amount;

const state=getActivation();

state.packageId=item.id;
state.packageName=item.name;
state.amount=amount;
state.status="pending";
state.paymentMethod=data.payment_method||activePaymentMethod;

state.registrationId=registration.registrationId;
state.registrationToken=registration.registrationToken;

state.payment={
paymentId:data.paymentId,
statusToken:data.statusToken,
reference:data.reference,
amount,
account_number:data.account_number,
account_name:data.account_name,
bank_name:data.bank_name,
expires_at:data.expires_at,
payment_method:data.payment_method||activePaymentMethod
};

if(!data.paymentId||!data.statusToken){
throw new Error("The payment provider did not return complete payment details.");
}

if(!saveActivation(state)){
throw new Error("Unable to save payment details. Please try again.");
}

pending=false;
creatingPayment=false;

showPayment(item);

}catch(error){

console.error("Merrytask payment creation error:",error);

creatingPayment=false;

setButton("TRY AGAIN",false);
setMessage(error.message||"Unable to generate payment details.");

}
}

/* PACKAGE SELECTION */

root.addEventListener("click",event=>{
const button=event.target.closest("[data-package]");

if(!button||!root.contains(button)||!getEmail())return;

const item=getPackage(button.dataset.package);
if(!item)return;

if(getActivation().activated===true){
refreshGate();
return;
}

createPayment(item);
});

/* CHANGE PACKAGE */

root.querySelector("#mta-change-package").addEventListener("click",()=>{
const state=getActivation();

if(state.activated===true||verifying||creatingPayment)return;

stopPolling();

delete state.packageId;
delete state.packageName;
delete state.amount;
delete state.status;
delete state.payment;
delete state.paymentMethod;

saveActivation(state);

localStorage.removeItem(ACTIVE_PACKAGE_KEY);

pending=false;
showPackages();
});

/* COPY ACCOUNT OR AMOUNT */

root.addEventListener("click",async event=>{
const button=event.target.closest("[data-copy]");

if(!button||!root.contains(button))return;

const state=getActivation();
const payment=state.payment||{};

const value=button.dataset.copy==="account"
?payment.account_number
:selectedPackage
?String(state.amount||payment.amount||selectedPackage.price)
:"";

if(!value)return;

try{

await navigator.clipboard.writeText(value);

const old=button.textContent;
button.textContent="✓";

setTimeout(()=>button.textContent=old,1200);

}catch(error){
setMessage("Unable to copy automatically. Please copy manually.");
}
});

/* APPROVE ACTIVATION */

function applyApprovedPayment(detail){
detail=detail||{};

const email=getEmail();
const state=getActivation();

if(!email||state.activated===true)return false;

const returnedEmail=String(
detail.user&&detail.user.email||
detail.email||
""
).trim().toLowerCase();

if(returnedEmail!==email)return false;

if(detail.packageId&&detail.packageId!==state.packageId)return false;

if(
detail.amount!==undefined&&
Number(detail.amount)!==Number(state.amount)
)return false;

if(detail.token){
localStorage.setItem(SESSION_KEY,JSON.stringify(detail.token));
}

const user=detail.user||{};
const account=getAccount();

const updated={
...account,
id:user.id||account.id,
firstName:user.firstName||account.firstName,
lastName:user.lastName||account.lastName,
fullName:user.fullName||user.name||account.fullName,
name:user.name||user.fullName||account.name,
email:user.email||email,
phone:user.phone||account.phone,
username:user.username||account.username,
country:user.country||account.country,
countryCode:user.countryCode||account.countryCode,
status:user.status||"active",
activated:true,
packageId:state.packageId,
activationAmount:Number(detail.amount)||Number(state.amount)||0,
activatedAt:user.activatedAt||new Date().toISOString()
};

localStorage.setItem(ACCOUNT_KEY,JSON.stringify(updated));

state.activated=true;
state.activatedAt=updated.activatedAt;
state.status="activated";

if(!saveActivation(state))return false;

syncEarnPackage(state);
syncDashboardActivation(true);
stopPolling();

pending=false;
verifying=false;
selectedPackage=null;

showNormalDashboardContent();

window.dispatchEvent(new CustomEvent("merrytask:activation-approved",{
detail:{
email,
packageId:state.packageId,
packageName:state.packageName,
amount:state.amount
}
}));

window.dispatchEvent(new CustomEvent("merrytask:account-activated",{
detail:{
email,
packageId:state.packageId,
packageName:state.packageName,
amount:state.amount
}
}));

window.dispatchEvent(new CustomEvent("merrytask:account-updated",{
detail:updated
}));

return true;
}

/* VERIFY PAYMENT */

async function verifyPayment(){
if(verifying)return;

const state=getActivation();
const payment=state.payment||{};

if(!payment.paymentId||!payment.statusToken){
setMessage("Payment verification details are missing.");
return;
}

verifying=true;

setButton("VERIFYING PAYMENT...",true);
setMessage("Checking your payment. Please wait...");

try{

const response=await fetch(API+"/api/payment-status",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify({
paymentId:payment.paymentId,
statusToken:payment.statusToken
})
});

const data=await response.json().catch(()=>({}));

if(!response.ok||data.status!==true){
throw new Error(data.message||"Payment verification failed. Try again.");
}

if(data.activated===true&&data.paymentStatus==="approved"){

verifying=false;

applyApprovedPayment({
...data,
email:data.user&&data.user.email,
packageId:state.packageId,
amount:state.amount
});

return;
}

if(["expired","superseded"].includes(data.paymentStatus)){

state.status=data.paymentStatus;
saveActivation(state);

pending=false;
verifying=false;

root.querySelector("#mta-payment-status").textContent=
data.paymentStatus.toUpperCase();

setButton("PAYMENT REQUEST ENDED",true);

setMessage(data.message||"This payment request is no longer active.");

return;
}

pending=true;

setButton("CHECK PAYMENT AGAIN",false);

root.querySelector("#mta-payment-status").textContent="AWAITING PAYMENT";

setMessage(
"Payment has not been confirmed yet. Once your transfer is received, check again."
);

}catch(error){

console.error("Merrytask verification error:",error);

setButton("CHECK PAYMENT AGAIN",false);
setMessage(error.message||"Unable to verify payment. Please try again.");

}finally{
verifying=false;
}
}

/* PAYMENT BUTTON */

root.querySelector("#mta-paid-btn").addEventListener("click",()=>{
if(!selectedPackage||creatingPayment||verifying)return;

pending=true;
verifyPayment();
});

/* ACCOUNT AND NAVIGATION EVENTS */

[
"merrytask:account-updated",
"merrytask:account-created",
"merrytask:login-success",
"merrytask:signup-success",
"merrytask:login",
"merrytask:signup",
"merrytask:signup-saved"
].forEach(name=>{
window.addEventListener(name,handleAccountChange);
});

/* Dashboard-open is also treated as an account transition. */
window.addEventListener("merrytask:dashboard-open",handleAccountChange);

window.addEventListener("hashchange",refreshGate);
window.addEventListener("pageshow",refreshGate);
window.addEventListener("merrytask:navigate",refreshGate);
window.addEventListener("liora:navigate",refreshGate);

window.addEventListener("storage",event=>{
if(
event.key===ACCOUNT_KEY||
event.key===SESSION_KEY||
event.key===REGISTRATION_KEY||
(event.key&&event.key.startsWith(ACTIVATION_PREFIX))
){
handleAccountChange();
}
});

/* PUBLIC API */

window.MerrytaskActivationV1={
refresh:refreshGate,
verify:verifyPayment,
refreshFees:loadActivationFees,
isActivated:()=>getActivation().activated===true||
getAccount().activated===true||
getAccount().status==="active"||
getAccount().status==="activated",
isLocked:()=>!!getEmail()&&
!getActivation().activated&&
getAccount().activated!==true&&
getAccount().status!=="active"&&
getAccount().status!=="activated",
getStatus:getActivation,
getPackages:()=>PACKAGES,
applyVerifiedActivation:applyApprovedPayment,
restoreFromBackend:restoreActivationFromBackend,
getPaymentMethod:()=>activePaymentMethod,
getRegistration:getRegistration
};

/* INITIALIZE */

syncTheme();
renderPackages();

/* Render immediately if an account already exists. */
displayCurrentActivation();

/* Load settings in the background; do not delay gate rendering. */
loadActivationFees().then(()=>{
renderPackages();
refreshGate();
});

/* Run the gate independently of the settings request. */
refreshGate();

})();
