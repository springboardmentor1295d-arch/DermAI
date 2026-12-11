import { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";
const TOKEN_KEY = "dermai_access_token";

const CLASS_INFO = {
  ACK: "Actinic Keratosis",
  BCC: "Basal Cell Carcinoma",
  MEL: "Melanoma",
  NEV: "Melanocytic Nevus",
  SCC: "Squamous Cell Carcinoma",
  SEK: "Seborrheic Keratosis",
};

const MODEL_VERSION_FALLBACK = "EfficientNetB0-ONNX-v2";

const styles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap');

*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:#f1f6f5;color:#183b37;font-family:'DM Sans',sans-serif;font-size:17px}
button,input,select,textarea{font:inherit}
button{cursor:pointer}
button:disabled{opacity:.55;cursor:not-allowed}
::selection{background:#b8e9dc;color:#073e3c}

.d-app{min-height:100vh;background:linear-gradient(135deg,#f1f7f5 0%,#f7faf9 55%,#edf6f3 100%)}
.d-auth{min-height:100vh;display:grid;grid-template-columns:1fr 1fr;background:#fff}
.d-auth-left{background:linear-gradient(145deg,#052f2e 0%,#07594f 48%,#078b78 100%);color:white;padding:58px 9%;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden}
.d-auth-left:before,.d-auth-left:after{content:"";position:absolute;border:1px solid #ffffff20;border-radius:50%;width:520px;height:520px;right:-180px;top:8%;pointer-events:none}
.d-auth-left:after{width:350px;height:350px;right:-95px;top:20%}
.d-brand{display:flex;align-items:center;gap:12px;font-family:Manrope,sans-serif;font-size:24px;font-weight:800;letter-spacing:-.7px;position:relative;z-index:1}
.d-brand-mark{width:44px;height:44px;border-radius:14px;background:#d7f5e9;color:#08786b;display:grid;place-items:center;font-size:25px;box-shadow:0 5px 18px #001f1c35}
.d-auth-copy{max-width:540px;position:relative;z-index:1}
.d-auth-copy .eyebrow{font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#a8e7d5;font-weight:800}
.d-auth-copy h1{font:800 clamp(38px,4.4vw,58px)/1.12 Manrope,sans-serif;letter-spacing:-2.5px;margin:20px 0}
.d-auth-copy p{color:#d0e7e2;font-size:18px;line-height:1.8;max-width:470px}
.d-feature-list{display:grid;gap:19px;margin-top:36px}
.d-feature{display:flex;align-items:center;gap:13px;color:#e5f5f1;font-size:17px;font-weight:600}
.d-feature-icon{width:34px;height:34px;border-radius:11px;background:#ffffff18;display:grid;place-items:center;color:#b9f0dc;font-size:18px}
.d-auth-foot{font-size:14px;color:#b5d5ce;position:relative;z-index:1}
.d-auth-right{display:flex;align-items:center;justify-content:center;padding:45px 7%}
.d-auth-card{width:100%;max-width:450px}
.d-auth-card h2{font:800 35px Manrope,sans-serif;letter-spacing:-1.3px;margin:0 0 10px;color:#173e39}
.d-muted{color:#718984;font-size:17px;line-height:1.75}
.d-form{display:grid;gap:19px;margin-top:30px}
.d-field{display:grid;gap:9px}
.d-field label{font-size:16px;font-weight:800;color:#365b54}
.d-input{width:100%;border:1.5px solid #dce9e4;border-radius:13px;padding:16px 17px;background:#fbfdfc;color:#183b37;outline:none;transition:border-color .2s,box-shadow .2s,background .2s;font-size:17px;min-height:54px}
.d-input:focus{border-color:#159b86;box-shadow:0 0 0 4px #159b8619;background:white}
.d-input::placeholder{color:#9aadaa}
textarea.d-input{resize:vertical;min-height:105px}
.d-primary{border:0;border-radius:12px;background:linear-gradient(135deg,#087e72,#079987);color:white;padding:16px 21px;font-weight:800;font-size:16px;transition:transform .2s,box-shadow .2s,filter .2s;box-shadow:0 5px 14px #087e7220}
.d-primary:hover{background:linear-gradient(135deg,#06685f,#087e72);transform:translateY(-2px);box-shadow:0 8px 20px #087e7230}
.d-secondary{border:1.5px solid #d9e8e2;border-radius:12px;background:white;color:#315b53;padding:14px 17px;font-weight:800;font-size:15px;transition:.2s}
.d-secondary:hover{border-color:#159b86;color:#087e72;background:#f4fbf8}
.d-link{border:0;background:none;color:#078474;font-weight:800;padding:0;font-size:16px}
.d-link:hover{text-decoration:underline}
.d-error{background:#fff0ef;color:#a63e36;border:1px solid #f4d0cc;padding:14px 16px;border-radius:12px;font-size:15px;line-height:1.6}
.d-success{background:#eaf8f2;color:#147451;border:1px solid #ccebdd;padding:14px 16px;border-radius:12px;font-size:15px;line-height:1.6}
.d-small-note{font-size:14px;color:#91a5a1;line-height:1.8;margin-top:24px}

.d-layout{display:flex;min-height:100vh}
.d-sidebar{width:265px;background:#fff;border-right:1px solid #e3eeea;padding:27px 18px;display:flex;flex-direction:column;flex-shrink:0;box-shadow:5px 0 24px #183b3707;position:relative;z-index:2}
.d-sidebar .d-brand{padding:0 10px;color:#153e3a}
.d-nav-label{font-size:13px;text-transform:uppercase;letter-spacing:1.6px;color:#9aadaa;font-weight:800;padding:34px 13px 13px}
.d-nav{display:flex;align-items:center;gap:13px;padding:15px 14px;border:0;border-radius:12px;background:transparent;color:#627d76;text-align:left;font-weight:700;font-size:16px;margin:4px 0;width:100%;transition:background .2s,color .2s,transform .2s}
.d-nav:hover{background:#f0f8f5;color:#087e72;transform:translateX(2px)}
.d-nav.active{background:linear-gradient(110deg,#e5f5ef,#f0faf6);color:#087e72;box-shadow:inset 3px 0 #0a947e}
.d-nav-icon{width:25px;text-align:center;font-size:22px}
.d-side-bottom{margin-top:auto;border-top:1px solid #edf1ef;padding:18px 7px 0}
.d-user-mini{display:flex;align-items:center;gap:11px;padding:11px 5px}
.d-avatar{width:42px;height:42px;border-radius:14px;background:linear-gradient(135deg,#dff2ec,#c9eee1);color:#087e72;display:grid;place-items:center;font-weight:900;font-size:18px}
.d-user-name{font-size:15px;font-weight:800;color:#25433f}
.d-user-email{font-size:13px;color:#8a9c98;margin-top:4px;max-width:150px;overflow:hidden;text-overflow:ellipsis}
.d-main{flex:1;min-width:0;padding:32px 4.2% 55px}
.d-topbar{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-bottom:30px;padding-bottom:21px;border-bottom:1px solid #e4eeea}
.d-topbar h1{font:800 33px Manrope,sans-serif;letter-spacing:-1px;margin:0;color:#173e39}
.d-topbar p{font-size:16px;color:#81938f;margin:7px 0 0}
.d-top-actions{display:flex;align-items:center;gap:10px}
.d-online{font-size:14px;color:#16815e;background:#e5f7ed;padding:11px 15px;border-radius:30px;font-weight:800;border:1px solid #cdebd9}
.d-welcome{background:linear-gradient(112deg,#073f3b 0%,#08796d 57%,#0c9b84 100%);border-radius:20px;padding:33px 34px;color:white;display:flex;justify-content:space-between;align-items:center;gap:20px;overflow:hidden;position:relative;box-shadow:0 12px 30px #075d5323}
.d-welcome:after{content:"✳";position:absolute;right:8%;top:-56px;font-size:230px;line-height:1;color:#ffffff0b;font-weight:200;pointer-events:none}
.d-welcome h2{font:800 29px Manrope,sans-serif;margin:0 0 10px;position:relative;z-index:1;letter-spacing:-.7px}
.d-welcome p{font-size:17px;color:#d0eee7;margin:0;line-height:1.8;max-width:570px;position:relative;z-index:1}
.d-welcome .d-primary{background:white;color:#08776b;position:relative;z-index:1;white-space:nowrap;box-shadow:0 5px 15px #003b3425}
.d-welcome .d-primary:hover{background:#e9faf3}
.d-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:24px 0}
.d-stat{background:white;border:1px solid #e4eeea;border-radius:16px;padding:22px 23px;box-shadow:0 5px 18px #183b3706;transition:transform .2s,box-shadow .2s}
.d-stat:hover{transform:translateY(-3px);box-shadow:0 10px 25px #183b3710}
.d-stat-top{display:flex;justify-content:space-between;align-items:center;color:#718984;font-size:15px;font-weight:700}
.d-stat-icon{width:42px;height:42px;border-radius:13px;background:#eaf6f2;display:grid;place-items:center;color:#087e72;font-size:22px}
.d-stat strong{display:block;font:800 34px Manrope,sans-serif;margin-top:13px;color:#193c38}
.d-section{background:white;border:1px solid #e4eeea;border-radius:17px;padding:25px;margin-top:20px;box-shadow:0 5px 20px #183b3705}
.d-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px}
.d-section-head h3{font:800 22px Manrope,sans-serif;margin:0;color:#193f39;letter-spacing:-.4px}
.d-section-head span{font-size:14px;color:#81958e}
.d-empty{text-align:center;padding:42px 16px;color:#81938f;font-size:16px}
.d-empty-icon{width:60px;height:60px;border-radius:18px;background:#eef7f4;margin:0 auto 15px;display:grid;place-items:center;font-size:27px;color:#0b8879}
.d-empty strong{display:block;color:#365651;font-size:18px;margin-bottom:7px}
.d-empty p{font-size:15px;margin:0 0 19px;line-height:1.7}
.d-upload-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(260px,.8fr);gap:22px}
.d-drop{border:2px dashed #bcd9d0;border-radius:16px;background:linear-gradient(145deg,#f9fcfb,#f3faf7);padding:42px 22px;text-align:center;transition:.2s}
.d-drop:hover{border-color:#159b86;background:#effaf5}
.d-upload-icon{font-size:42px;color:#0b8c7b;margin-bottom:13px}
.d-drop h3{font:800 21px Manrope,sans-serif;margin:0 0 10px;color:#234b43;overflow-wrap:anywhere}
.d-drop p{font-size:16px;color:#859894;line-height:1.8;margin:0 0 18px}
.d-file-input{display:none}
.d-preview{width:100%;max-height:330px;object-fit:contain;border-radius:14px;background:#edf4f1;margin-top:17px;border:1px solid #e2ece7}
.d-result-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.d-result-main{display:flex;align-items:center;gap:17px;margin:23px 0}
.d-result-badge{width:68px;height:68px;border-radius:19px;background:linear-gradient(135deg,#e8f6f0,#d7f1e7);color:#087e72;display:grid;place-items:center;font-size:26px;font-weight:900}
.d-result-main h3{margin:0 0 7px;font:800 23px Manrope,sans-serif;color:#193f39}
.d-result-main p{margin:0;color:#82938f;font-size:15px;line-height:1.6}
.d-score-row{display:grid;grid-template-columns:165px 1fr 65px;align-items:center;gap:13px;margin:16px 0;font-size:16px}
.d-score-track{height:11px;background:#edf3f1;border-radius:20px;overflow:hidden}
.d-score-fill{height:100%;background:linear-gradient(90deg,#0b8e7c,#59c5a0);border-radius:20px;transition:width .4s ease}
.d-score-value{text-align:right;color:#52706a;font-weight:800}
.d-disclaimer{background:#fff9e9;border:1px solid #f0e5bf;color:#78652c;border-radius:12px;padding:16px 17px;font-size:14px;line-height:1.85;margin-top:19px}
.d-table-wrap{overflow-x:auto;border:1px solid #edf2ef;border-radius:12px}
.d-table{width:100%;border-collapse:collapse;min-width:560px}
.d-table th{text-align:left;font-size:13px;text-transform:uppercase;letter-spacing:.8px;color:#80958e;padding:16px 14px;background:#f7faf9;border-bottom:1px solid #e9f0ed;white-space:nowrap}
.d-table td{font-size:15px;padding:17px 14px;border-bottom:1px solid #edf2ef;color:#4e6963}
.d-table tr:last-child td{border-bottom:0}
.d-table tr:hover td{background:#f8fcfa}
.d-pill{display:inline-block;padding:7px 11px;border-radius:20px;background:#e8f6f0;color:#087e72;font-size:13px;font-weight:900;white-space:nowrap}
.d-view{border:0;background:#eef8f4;color:#078474;font-size:15px;font-weight:800;padding:8px 11px;border-radius:9px}
.d-view:hover{background:#dff2e9}
.d-delete{border:1px solid #f1d5d2;border-radius:9px;background:#fff5f4;color:#b43e35;padding:9px 12px;font-size:14px;font-weight:800}
.d-delete:hover{background:#ffe9e7;border-color:#e9aaa4}
.d-delete:disabled{opacity:.5;cursor:not-allowed}
.d-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}
.d-info-card{background:linear-gradient(145deg,#f8fbfa,#f4f9f7);border:1px solid #e6efeb;border-radius:14px;padding:19px}
.d-info-card strong{display:block;font-size:17px;margin-bottom:8px;color:#2c5149}
.d-info-card p{font-size:15px;color:#718984;line-height:1.8;margin:0}
.d-patient-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;margin-top:20px}
.d-patient-form .d-field{min-width:0}
.d-patient-form .d-field.full{grid-column:1/-1}
.d-patient-actions{display:flex;gap:9px;flex-wrap:wrap}
.d-search{max-width:360px}
.d-mobile-head{display:none}
.d-mobile-nav{display:none}
.d-footer{text-align:center;color:#91a59e;font-size:13px;margin-top:32px;padding:15px}

.d-compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.d-compare-card{background:linear-gradient(145deg,#f8fbfa,#f2f8f5);border:1px solid #e3eee8;border-radius:16px;padding:22px;min-width:0;box-shadow:0 4px 14px #183b3705}
.d-compare-card h4{font:800 19px Manrope,sans-serif;margin:0 0 10px;color:#193c38}
.d-compare-score{font:800 34px Manrope,sans-serif;color:#087e72;margin:14px 0 7px}
.d-compare-meta{font-size:15px;color:#718984;line-height:1.9;overflow-wrap:anywhere;margin-top:12px}
.d-compare-row{display:grid;grid-template-columns:minmax(100px,1fr) minmax(100px,1.5fr) 60px;align-items:center;gap:11px;margin:15px 0;font-size:15px}
.d-compare-row strong{overflow-wrap:anywhere;color:#365b54}
.d-compare-selects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.d-compare-selects .d-field{min-width:0}
.d-feature-banner{border:1px solid #dcefe8;background:linear-gradient(110deg,#effaf5,#f8fcfa);border-radius:15px;padding:20px;margin-bottom:20px}
.d-feature-banner strong{display:block;color:#1d4a42;font-size:18px;margin-bottom:7px}
.d-feature-banner p{color:#708b83;font-size:15px;line-height:1.8;margin:0}

@media(max-width:1050px){
  .d-sidebar{width:235px}
  .d-main{padding:27px 24px}
}
@media(max-width:900px){
  .d-sidebar{width:215px}
  .d-main{padding:25px 20px}
  .d-upload-grid{grid-template-columns:1fr}
}
@media(max-width:680px){
  .d-auth{grid-template-columns:1fr}
  .d-auth-left{display:none}
  .d-auth-right{min-height:100vh;padding:30px 23px}
  .d-sidebar{display:none}
  .d-mobile-head{display:flex;align-items:center;justify-content:space-between;background:white;padding:14px 17px;border-bottom:1px solid #e6eeeb}
  .d-mobile-head .d-brand{font-size:20px}
  .d-mobile-nav{display:flex;overflow-x:auto;gap:5px;padding:9px 12px;background:white;border-bottom:1px solid #e6eeeb}
  .d-mobile-nav .d-nav{width:auto;white-space:nowrap;padding:11px 13px;margin:0;font-size:14px}
  .d-layout{display:block}
  .d-main{padding:21px 14px 35px}
  .d-topbar{align-items:flex-start;padding-bottom:17px}
  .d-topbar h1{font-size:25px}
  .d-online{display:none}
  .d-top-actions .d-secondary{display:none}
  .d-welcome{padding:23px;align-items:flex-start;flex-direction:column}
  .d-welcome h2{font-size:25px}
  .d-welcome p{font-size:15px}
  .d-stats{grid-template-columns:1fr 1fr;gap:11px}
  .d-stat{padding:15px}
  .d-stat strong{font-size:25px}
  .d-stat-top{font-size:13px}
  .d-stat-icon{width:34px;height:34px;font-size:18px}
  .d-info-grid{grid-template-columns:1fr}
  .d-patient-form{grid-template-columns:1fr}
  .d-patient-form .d-field.full{grid-column:auto}
  .d-score-row{grid-template-columns:100px 1fr 48px;gap:8px;font-size:13px}
  .d-compare-grid,.d-compare-selects{grid-template-columns:1fr}
  .d-section{padding:18px}
  .d-section-head h3{font-size:19px}
  .d-table td{font-size:14px}
  .d-compare-row{grid-template-columns:95px 1fr 50px;font-size:13px}
  .d-compare-card{padding:17px}
  .d-auth-card h2{font-size:30px}
}
@media(min-width:681px){
  .d-mobile-head,.d-mobile-nav{display:none}
}

/* Final typography and accessibility refinements */
body{font-size:17px}
.d-main{font-size:17px}
.d-topbar h1{font-size:34px}
.d-topbar p{font-size:17px}
.d-nav{font-size:16px}
.d-nav-label{font-size:13px}
.d-welcome h2{font-size:30px}
.d-welcome p{font-size:17px}
.d-stat-top{font-size:16px}
.d-stat strong{font-size:35px}
.d-section-head h3{font-size:23px}
.d-section-head span{font-size:15px}
.d-muted{font-size:17px}
.d-field label{font-size:17px}
.d-input{font-size:17px}
.d-primary{font-size:16px}
.d-secondary{font-size:16px}
.d-link{font-size:16px}
.d-table th{font-size:13px}
.d-table td{font-size:16px}
.d-pill{font-size:13px}
.d-view{font-size:15px}
.d-delete{font-size:14px}
.d-info-card strong{font-size:17px}
.d-info-card p{font-size:16px}
.d-empty strong{font-size:18px}
.d-empty p{font-size:16px}
.d-drop h3{font-size:22px}
.d-drop p{font-size:16px}
.d-score-row{font-size:16px}
.d-result-main h3{font-size:24px}
.d-result-main p{font-size:16px}
.d-disclaimer{font-size:15px}
.d-footer{font-size:14px}
.d-feature{font-size:17px}
.d-auth-card h2{font-size:35px}
.d-auth-card .d-muted{font-size:17px}
.d-small-note{font-size:14px}
.d-compare-row{font-size:15px}

@media(max-width:680px){
  .d-topbar h1{font-size:25px}
  .d-main{padding:20px 14px 35px}
  .d-section{padding:18px}
  .d-section-head h3{font-size:19px}
  .d-welcome h2{font-size:24px}
  .d-welcome p{font-size:15px}
  .d-stat-top{font-size:13px}
  .d-stat strong{font-size:24px}
  .d-table td{font-size:14px}
  .d-mobile-nav .d-nav{font-size:14px}
  .d-compare-row{grid-template-columns:95px 1fr 50px;font-size:13px}
}

/* Extra visual polish */
.d-section,.d-stat,.d-compare-card{transition:box-shadow .2s ease,border-color .2s ease}
.d-section:hover{border-color:#d8e9e2}
.d-primary:focus-visible,.d-secondary:focus-visible,.d-nav:focus-visible,.d-link:focus-visible{outline:3px solid #69cdb2;outline-offset:3px}
.d-input:focus-visible{outline:none}
.d-table td:first-child{font-weight:700;color:#365b54}
.d-section-head .d-pill{margin-left:auto}
.d-welcome .d-primary{font-size:16px}
.d-result-head .d-pill{padding:8px 13px}
.d-info-card{min-height:95px}
.d-feature-banner{box-shadow:0 4px 14px #087e7208}
.d-compare-score{letter-spacing:-1px}
.d-footer{line-height:1.7}
@media(max-width:680px){
  .d-auth-right{padding:25px 19px}
  .d-stats{gap:9px}
  .d-stat{padding:13px}
  .d-stat-top{gap:5px}
  .d-welcome{border-radius:16px}
  .d-section{border-radius:14px}
}
`;

function App() {
  function downloadCSV(filename, rows) {
    if (!rows || rows.length === 0) {
      window.alert("No records available to export.");
      return;
    }

    const headers = Object.keys(rows[0]);

    const escapeCSV = (value) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) =>
        headers.map((header) => escapeCSV(row[header])).join(",")
      ),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");

  const [page, setPage] = useState("overview");
  const [history, setHistory] = useState([]);
  const [historySearch, setHistorySearch] = useState("");
  const [totalCases, setTotalCases] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [apiStatus, setApiStatus] = useState("Checking");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [selectedCase, setSelectedCase] = useState(null);

  const [patients, setPatients] = useState([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientSaving, setPatientSaving] = useState(false);
  const [patientDeletingId, setPatientDeletingId] = useState(null);
  const [patientSearch, setPatientSearch] = useState("");
  const [patientError, setPatientError] = useState("");
  const [patientMessage, setPatientMessage] = useState("");
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientForm, setPatientForm] = useState({
    patient_code: "",
    name: "",
    age: "",
    gender: "",
    notes: "",
  });

  const [compareFirstId, setCompareFirstId] = useState("");
  const [compareSecondId, setCompareSecondId] = useState("");
  const [comparisonRecords, setComparisonRecords] = useState([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState("");

  async function request(path, options = {}, authToken = token) {
    const headers = { ...(options.headers || {}) };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const response = await fetch(`${API}${path}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401 && authToken) {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
        setUser(null);
      }
      throw new Error(data.detail || data.message || "Something went wrong.");
    }
    return data;
  }

  async function loadHistory(authToken = token) {
    if (!authToken) return;

    setHistoryLoading(true);
    try {
      const data = await request("/history?limit=50", {}, authToken);
      setHistory(data.history || []);
      setTotalCases(data.total_cases || 0);
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function loadPatients(authToken = token) {
    if (!authToken) return;
    setPatientsLoading(true);
    setPatientError("");
    try {
      const data = await request("/patients", {}, authToken);
      const rows = Array.isArray(data)
        ? data
        : data.patients || data.items || data.records || data.data || [];
      setPatients(rows);
    } catch (error) {
      setPatientError(error.message || "Unable to load patients.");
    } finally {
      setPatientsLoading(false);
    }
  }

  function patientIdOf(patient) {
    return patient.id ?? patient.patient_id;
  }

  function resetPatientForm() {
    setPatientForm({
      patient_code: "",
      name: "",
      age: "",
      gender: "",
      notes: "",
    });
    setEditingPatientId(null);
  }

  function editPatient(patient) {
    setEditingPatientId(patientIdOf(patient));
    setPatientForm({
      patient_code: patient.patient_code || "",
      name: patient.name || "",
      age: patient.age ?? "",
      gender: patient.gender || "",
      notes: patient.notes || "",
    });
    setPatientError("");
    setPatientMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function savePatient(event) {
    event.preventDefault();
    setPatientSaving(true);
    setPatientError("");
    setPatientMessage("");

    const body = {
      name: patientForm.name.trim(),
      age: patientForm.age === "" ? null : Number(patientForm.age),
      gender: patientForm.gender.trim() || null,
      notes: patientForm.notes.trim() || null,
    };

    if (!editingPatientId) body.patient_code = patientForm.patient_code.trim();

    try {
      await request(
        editingPatientId ? `/patients/${editingPatientId}` : "/patients",
        {
          method: editingPatientId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      await loadPatients();
      setPatientMessage(
        editingPatientId
          ? "Patient details updated."
          : "Patient registered successfully."
      );
      resetPatientForm();
    } catch (error) {
      setPatientError(error.message || "Unable to save patient.");
    } finally {
      setPatientSaving(false);
    }
  }

  async function deletePatient(patient) {
    const confirmed = window.confirm(
      `Delete patient ${patient.name} (${patient.patient_code})?`
    );
    if (!confirmed) return;

    setPatientDeletingId(patientIdOf(patient));
    setPatientError("");
    setPatientMessage("");

    try {
      const patientId = patientIdOf(patient);
      await request(`/patients/${patientId}`, { method: "DELETE" });
      setPatients((current) =>
        current.filter((item) => patientIdOf(item) !== patientId)
      );
      if (String(selectedPatientId) === String(patientId)) {
        setSelectedPatientId("");
      }
      if (editingPatientId === patientId) resetPatientForm();
      setPatientMessage("Patient deleted successfully.");
    } catch (error) {
      setPatientError(error.message || "Unable to delete patient.");
    } finally {
      setPatientDeletingId(null);
    }
  }

  async function handleDelete(caseId) {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete analysis record #${caseId}?`
    );

    if (!confirmed) return;

    setDeletingId(caseId);
    setUploadError("");

    try {
      await request(`/history/${caseId}`, {
        method: "DELETE",
      });

      setHistory((previous) =>
        previous.filter((item) => item.id !== caseId)
      );
      setTotalCases((previous) => Math.max(0, previous - 1));

      if (selectedCase?.id === caseId) {
        setSelectedCase(null);
        setPage("history");
      }

      setComparisonRecords((previous) =>
        previous.filter((record) => record.id !== caseId)
      );

      await loadHistory();
      window.alert(`Analysis record #${caseId} deleted successfully.`);
    } catch (error) {
      setUploadError(`Unable to delete record #${caseId}: ${error.message}`);
    } finally {
      setDeletingId(null);
    }
  }

  async function checkSession(authToken) {
    try {
      const data = await request("/auth/me", {}, authToken);
      setUser(data.user);
      await Promise.all([
        loadHistory(authToken),
        loadPatients(authToken),
      ]);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setToken("");
      setUser(null);
    }
  }

  useEffect(() => {
    let active = true;

    fetch(`${API}/health`)
      .then((response) => response.json())
      .then((data) => {
        if (active) {
          setApiStatus(
            data.status === "healthy" ? "Connected" : "Unavailable"
          );
        }
      })
      .catch(() => {
        if (active) setApiStatus("Offline");
      });

    if (token) checkSession(token);

    return () => {
      active = false;
    };
    // Initial session check only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function saveLogin(data) {
    localStorage.setItem(TOKEN_KEY, data.access_token);
    setToken(data.access_token);
    setUser(data.user);
    setAuthError("");
    setAuthSuccess("");
    setPassword("");
    setPage("overview");
    loadHistory(data.access_token);
    loadPatients(data.access_token);
  }

  async function handleAuth(event) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    setAuthSuccess("");

    try {
      const endpoint =
        authMode === "login" ? "/auth/login" : "/auth/signup";

      const body =
        authMode === "login"
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password };

      const data = await request(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        ""
      );

      saveLogin(data);
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await request("/auth/logout", { method: "POST" });
    } catch {
      // Clear local session even if the server is unreachable.
    }

    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setHistory([]);
    setPatients([]);
    setSelectedPatientId("");
    setTotalCases(0);
    setResult(null);
    setFile(null);
    setSelectedCase(null);
    setComparisonRecords([]);
    setCompareFirstId("");
    setCompareSecondId("");
    setPage("overview");
    setAuthMode("login");
  }

  function chooseFile(event) {
    const chosen = event.target.files?.[0];
    if (!chosen) return;

    setUploadError("");
    setResult(null);

    if (!["image/jpeg", "image/png"].includes(chosen.type)) {
      setUploadError("Please select a JPG or PNG image.");
      event.target.value = "";
      return;
    }

    if (chosen.size > 10 * 1024 * 1024) {
      setUploadError("The image must be smaller than 10 MB.");
      event.target.value = "";
      return;
    }

    setFile(chosen);
  }

  async function handleUpload(event) {
    event.preventDefault();

    if (!file) {
      setUploadError("Please choose an image first.");
      return;
    }

    setUploading(true);
    setUploadError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const uploadPath = selectedPatientId
        ? `/upload-image?patient_id=${encodeURIComponent(selectedPatientId)}`
        : "/upload-image";

      const data = await request(uploadPath, {
        method: "POST",
        body: formData,
      });

      setResult(data);
      await loadHistory();
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function openCase(caseId) {
    try {
      const data = await request(`/history/${caseId}`);
      setSelectedCase(data);
      setPage("case");
    } catch (error) {
      setUploadError(error.message);
    }
  }

  async function downloadReport(caseId) {
    try {
      const response = await fetch(`${API}/history/${caseId}/report`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        let message = "PDF report download failed.";
        try {
          const errorData = await response.json();
          message =
            errorData.detail || errorData.message || message;
        } catch {
          // Keep the default error message if the response is not JSON.
        }
        throw new Error(message);
      }

      const pdfBlob = await response.blob();
      const downloadUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = `DermAI_Analysis_${caseId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(
        () => URL.revokeObjectURL(downloadUrl),
        1000
      );
    } catch (error) {
      window.alert(
        error.message || "Unable to download the PDF report."
      );
    }
  }

  function startNewAnalysis() {
    setFile(null);
    setResult(null);
    setUploadError("");
    setPage("analyze");
  }

  async function compareAnalyses() {
    setCompareError("");
    setComparisonRecords([]);

    if (!compareFirstId || !compareSecondId) {
      setCompareError("Please select two analysis records.");
      return;
    }

    if (String(compareFirstId) === String(compareSecondId)) {
      setCompareError("Please select two different analysis records.");
      return;
    }

    setCompareLoading(true);

    try {
      const [firstRecord, secondRecord] = await Promise.all([
        request(`/history/${compareFirstId}`),
        request(`/history/${compareSecondId}`),
      ]);

      setComparisonRecords([firstRecord, secondRecord]);
    } catch (error) {
      setCompareError(
        error.message || "Unable to compare the selected records."
      );
    } finally {
      setCompareLoading(false);
    }
  }

  const navItems = [
    { id: "overview", label: "Overview", icon: "▦" },
    { id: "analyze", label: "New analysis", icon: "＋" },
    { id: "history", label: "Analysis history", icon: "◷" },
    { id: "compare", label: "Compare analyses", icon: "⇄" },
    { id: "patients", label: "Patients", icon: "♙" },
    { id: "about", label: "About DermAI", icon: "ⓘ" },
  ];

  function navigation() {
    return navItems.map((item) => (
      <button
        key={item.id}
        className={`d-nav ${page === item.id ? "active" : ""}`}
        onClick={() => {
          setPage(item.id);
          setUploadError("");
        }}
      >
        <span className="d-nav-icon">{item.icon}</span>
        {item.label}
      </button>
    ));
  }

  function Brand() {
    return (
      <div className="d-brand">
        <div className="d-brand-mark">✳</div>
        <span>DermAI</span>
      </div>
    );
  }

  function AuthScreen() {
    return (
      <div className="d-auth">
        <section className="d-auth-left">
          <Brand />
          <div className="d-auth-copy">
            <div className="eyebrow">
              AI-assisted skin image research
            </div>
            <h1>A clearer view of skin image analysis.</h1>
            <p>
              Explore an educational image-classification prototype
              powered by a deep-learning model, with organised
              analysis records.
            </p>
            <div className="d-feature-list">
              <div className="d-feature">
                <span className="d-feature-icon">✓</span>
                AI image classification prototype
              </div>
              <div className="d-feature">
                <span className="d-feature-icon">✓</span>
                Top-three model predictions
              </div>
              <div className="d-feature">
                <span className="d-feature-icon">✓</span>
                Personal analysis history
              </div>
            </div>
          </div>
          <div className="d-auth-foot">
            DermAI · Educational project prototype
          </div>
        </section>

        <section className="d-auth-right">
          <div className="d-auth-card">
            <Brand />
            <div style={{ marginTop: 40 }}>
              <h2>
                {authMode === "login"
                  ? "Welcome back"
                  : "Create your account"}
              </h2>
              <p className="d-muted">
                {authMode === "login"
                  ? "Sign in to continue to your DermAI workspace."
                  : "Register to save and view your image analysis records."}
              </p>
            </div>

            {authError && (
              <div className="d-error" style={{ marginTop: 20 }}>
                {authError}
              </div>
            )}

            {authSuccess && (
              <div className="d-success" style={{ marginTop: 20 }}>
                {authSuccess}
              </div>
            )}

            <form className="d-form" onSubmit={handleAuth}>
              {authMode === "signup" && (
                <div className="d-field">
                  <label>Full name</label>
                  <input
                    className="d-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </div>
              )}

              <div className="d-field">
                <label>Email address</label>
                <input
                  className="d-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div className="d-field">
                <label>Password</label>
                <input
                  className="d-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  maxLength={128}
                  required
                />
              </div>

              <button
                className="d-primary"
                type="submit"
                disabled={authLoading}
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Sign in to DermAI →"
                    : "Create account →"}
              </button>
            </form>

            <p
              className="d-muted"
              style={{ marginTop: 24, textAlign: "center" }}
            >
              {authMode === "login"
                ? "Don't have an account? "
                : "Already registered? "}
              <button
                className="d-link"
                onClick={() => {
                  setAuthMode(
                    authMode === "login" ? "signup" : "login"
                  );
                  setAuthError("");
                  setAuthSuccess("");
                }}
              >
                {authMode === "login"
                  ? "Create account"
                  : "Sign in"}
              </button>
            </p>

            <p className="d-small-note">
              By continuing, you understand that DermAI is an
              educational prototype. Its predictions are not medical
              diagnoses and must not guide treatment decisions.
            </p>
          </div>
        </section>
      </div>
    );
  }

  function ResultPanel({ data }) {
    if (!data) return null;

    const predictions = data.top_predictions || [];

    return (
      <section className="d-section">
        <div className="d-result-head">
          <div>
            <h3 style={{ margin: 0, fontFamily: "Manrope" }}>
              Analysis result
            </h3>
            <span className="d-muted">
              Model output ·{" "}
              {data.model_version || MODEL_VERSION_FALLBACK}
            </span>
          </div>
          <span className="d-pill">Analysis completed</span>
        </div>

        <div className="d-result-main">
          <div className="d-result-badge">AI</div>
          <div>
            <h3>
              {CLASS_INFO[data.predicted_class] ||
                data.predicted_class}
            </h3>
            <p>Model class code: {data.predicted_class}</p>
            <p style={{ marginTop: 5 }}>
              Highest model score:{" "}
              {(Number(data.confidence) * 100).toFixed(2)}%
            </p>
          </div>
        </div>

        <h4 style={{ fontSize: 18, margin: "22px 0 16px" }}>
          Top 3 model predictions
        </h4>

        {predictions.map((item, index) => (
          <div className="d-score-row" key={item.class_name}>
            <span>
              {index + 1}. {item.class_name}
            </span>
            <div className="d-score-track">
              <div
                className="d-score-fill"
                style={{
                  width: `${Math.min(100, item.score * 100)}%`,
                }}
              />
            </div>
            <span className="d-score-value">
              {(item.score * 100).toFixed(1)}%
            </span>
          </div>
        ))}

        <div className="d-disclaimer">{data.disclaimer}</div>
      </section>
    );
  }

  function OverviewPage() {
    const categoryCounts = history.reduce((counts, item) => {
      const code = String(
        item.predicted_class || "Unknown"
      ).toUpperCase();

      counts[code] = (counts[code] || 0) + 1;
      return counts;
    }, {});

    const categoryEntries = Object.entries(categoryCounts).sort(
      (a, b) => b[1] - a[1]
    );

    const maxCategoryCount = Math.max(
      1,
      ...categoryEntries.map((item) => item[1])
    );

    return (
      <>
        <div className="d-welcome">
          <div>
            <h2>
              Welcome back, {user?.name?.split(" ")[0] || "User"}
            </h2>
            <p>
              Your DermAI workspace is ready. Upload a skin image to
              explore the model's classification output and save
              your analysis.
            </p>
          </div>
          <button
            className="d-primary"
            onClick={startNewAnalysis}
          >
            ＋ New analysis
          </button>
        </div>

        <div className="d-stats">
          <div className="d-stat">
            <div className="d-stat-top">
              Your saved analyses
              <span className="d-stat-icon">▤</span>
            </div>
            <strong>{totalCases}</strong>
          </div>

          <div className="d-stat">
            <div className="d-stat-top">
              Model categories
              <span className="d-stat-icon">◈</span>
            </div>
            <strong>06</strong>
          </div>

          <div className="d-stat">
            <div className="d-stat-top">
              Model status
              <span className="d-stat-icon">◎</span>
            </div>
            <strong style={{ fontSize: 21, marginTop: 18 }}>
              {apiStatus}
            </strong>
          </div>
        </div>

        <section className="d-section">
          <div className="d-section-head">
            <div>
              <h3>Analysis Analytics</h3>
              <span>Saved predictions by model category</span>
            </div>
            <span className="d-pill">
              {history.length} records
            </span>
          </div>

          {categoryEntries.length === 0 ? (
            <div className="d-empty">
              <div className="d-empty-icon">▥</div>
              <strong>No analytics available yet</strong>
              <p>
                Complete an image analysis to see category statistics.
              </p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 19 }}>
              {categoryEntries.map(([code, count]) => (
                <div key={code}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      marginBottom: 8,
                      fontSize: 16,
                    }}
                  >
                    <span style={{ color: "#365651" }}>
                      <strong>{code}</strong>
                      {" — "}
                      {CLASS_INFO[code] || "Other"}
                    </span>
                    <strong>{count}</strong>
                  </div>

                  <div
                    style={{
                      height: 12,
                      borderRadius: 20,
                      background: "#edf3f1",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${(count / maxCategoryCount) * 100}%`,
                        height: "100%",
                        borderRadius: 20,
                        background:
                          "linear-gradient(90deg,#0b8e7c,#59c5a0)",
                        transition: "width .3s ease",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <p
            className="d-muted"
            style={{ fontSize: 14, marginTop: 20 }}
          >
            Statistics reflect saved model outputs, not disease
            prevalence or clinical diagnostic accuracy.
          </p>
        </section>

        <section className="d-section">
          <div className="d-section-head">
            <h3>Recent analysis</h3>
            <button
              className="d-link"
              onClick={() => setPage("history")}
            >
              View history →
            </button>
          </div>

          {historyLoading ? (
            <div className="d-empty">
              Loading your records...
            </div>
          ) : history.length === 0 ? (
            <div className="d-empty">
              <div className="d-empty-icon">＋</div>
              <strong>No analyses yet</strong>
              <p>
                Your completed image analyses will appear here.
              </p>
              <button
                className="d-primary"
                onClick={startNewAnalysis}
              >
                Start your first analysis
              </button>
            </div>
          ) : (
            <div className="d-table-wrap">
              <table className="d-table">
                <thead>
                  <tr>
                    <th>Image file</th>
                    <th>Model output</th>
                    <th>Score</th>
                    <th>Date</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 5).map((item) => (
                    <tr key={item.id}>
                      <td>{item.filename}</td>
                      <td>
                        <span className="d-pill">
                          {item.predicted_class}
                        </span>
                      </td>
                      <td>
                        {(Number(item.confidence) * 100).toFixed(1)}%
                      </td>
                      <td>
                        {new Date(
                          item.created_at
                        ).toLocaleDateString()}
                      </td>
                      <td>
                        <button
                          className="d-view"
                          onClick={() => openCase(item.id)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </>
    );
  }

  function AnalyzePage() {
    return (
      <>
        <div className="d-section" style={{ marginTop: 0 }}>
          <div className="d-section-head">
            <div>
              <h3>New image analysis</h3>
              <span className="d-muted">
                Upload a JPG or PNG image for model inference.
              </span>
            </div>
            <span className="d-pill">Maximum 10 MB</span>
          </div>

          <form onSubmit={handleUpload}>
            <div
              className="d-field"
              style={{ marginBottom: 18, maxWidth: 520 }}
            >
              <label htmlFor="dermai-patient">
                Link this analysis to a patient (optional)
              </label>
              <select
                id="dermai-patient"
                className="d-input"
                value={selectedPatientId}
                onChange={(event) =>
                  setSelectedPatientId(event.target.value)
                }
              >
                <option value="">No patient selected</option>
                {patients.map((patient) => (
                  <option
                    key={patientIdOf(patient)}
                    value={patientIdOf(patient)}
                  >
                    {patient.patient_code} — {patient.name}
                  </option>
                ))}
              </select>

              {patients.length === 0 && (
                <span className="d-muted">
                  Register a patient in the Patients section to link
                  a record.
                </span>
              )}
            </div>

            <div className="d-upload-grid">
              <div>
                <label
                  className="d-drop"
                  htmlFor="dermai-file"
                  style={{
                    display: "block",
                    cursor: "pointer",
                  }}
                >
                  <div className="d-upload-icon">⇧</div>
                  <h3>
                    {file
                      ? file.name
                      : "Select an image to analyse"}
                  </h3>
                  <p>
                    Choose a JPG or PNG image from your device.
                    <br />
                    Maximum file size: 10 MB.
                  </p>
                  <span
                    className="d-primary"
                    style={{ display: "inline-block" }}
                  >
                    Browse image
                  </span>
                </label>

                <input
                  id="dermai-file"
                  className="d-file-input"
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={chooseFile}
                />

                {preview && (
                  <img
                    className="d-preview"
                    src={preview}
                    alt="Selected image preview"
                  />
                )}
              </div>

              <div>
                <div
                  className="d-info-card"
                  style={{ height: "100%" }}
                >
                  <strong>Before you continue</strong>
                  <p>• Use a clear, well-lit image.</p>
                  <p>• Ensure the area of interest is visible.</p>
                  <p>• Avoid blurry or heavily filtered images.</p>
                  <p>
                    • Do not upload images you do not have permission
                    to use.
                  </p>
                  <div className="d-disclaimer">
                    This prototype is for educational demonstration
                    only. It does not provide medical advice or
                    diagnosis.
                  </div>
                </div>
              </div>
            </div>

            {uploadError && (
              <div
                className="d-error"
                style={{ marginTop: 16 }}
              >
                {uploadError}
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: 10,
                marginTop: 20,
                flexWrap: "wrap",
              }}
            >
              <button
                className="d-primary"
                type="submit"
                disabled={!file || uploading}
              >
                {uploading
                  ? "Analysing image..."
                  : "Run AI analysis →"}
              </button>

              <button
                className="d-secondary"
                type="button"
                onClick={() => {
                  setFile(null);
                  setResult(null);
                  setUploadError("");
                }}
              >
                Clear
              </button>
            </div>
          </form>
        </div>

        {result && <ResultPanel data={result} />}
      </>
    );
  }

  function HistoryPage() {
    const filteredHistory = history.filter((item) => {
      const query = historySearch.trim().toLowerCase();

      return (
        !query ||
        String(item.id).includes(query) ||
        String(item.filename || "").toLowerCase().includes(query) ||
        String(item.predicted_class || "")
          .toLowerCase()
          .includes(query) ||
        String(CLASS_INFO[item.predicted_class] || "")
          .toLowerCase()
          .includes(query)
      );
    });

    return (
      <section className="d-section" style={{ marginTop: 0 }}>
        <div
          className="d-section-head"
          style={{ flexWrap: "wrap" }}
        >
          <div style={{ minWidth: 220 }}>
            <h3>Analysis history</h3>
            <span className="d-muted">
              Your saved image-analysis records.
            </span>
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <button
              className="d-primary"
              onClick={() =>
                downloadCSV(
                  "DermAI_Analysis_History.csv",
                  history.map((item) => ({
                    Record_ID: item.id,
                    Filename: item.filename,
                    Prediction: item.predicted_class,
                    Score:
                      (Number(item.confidence) * 100).toFixed(2) +
                      "%",
                    Model: item.model_version,
                    Date: item.created_at,
                  }))
                )
              }
            >
              ↓ Export CSV
            </button>

            <button
              className="d-secondary"
              onClick={() => loadHistory()}
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        <input
          className="d-input"
          style={{ maxWidth: 440, marginBottom: 18 }}
          value={historySearch}
          onChange={(e) => setHistorySearch(e.target.value)}
          placeholder="Search by filename, category or record ID"
        />

        {uploadError && (
          <div
            className="d-error"
            style={{ marginBottom: 15 }}
          >
            {uploadError}
          </div>
        )}

        {historyLoading ? (
          <div className="d-empty">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="d-empty">
            <div className="d-empty-icon">◷</div>
            <strong>No saved records</strong>
            <p>
              Complete an image analysis to create your first record.
            </p>
            <button
              className="d-primary"
              onClick={startNewAnalysis}
            >
              New analysis
            </button>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="d-empty">
            <div className="d-empty-icon">⌕</div>
            <strong>No matching records</strong>
            <p>Try another filename, category or record ID.</p>
          </div>
        ) : (
          <div className="d-table-wrap">
            <table className="d-table">
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Image filename</th>
                  <th>Model output</th>
                  <th>Score</th>
                  <th>Model version</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((item) => (
                  <tr key={item.id}>
                    <td>#{item.id}</td>
                    <td>{item.filename}</td>
                    <td>
                      <span className="d-pill">
                        {item.predicted_class}
                      </span>
                    </td>
                    <td>
                      {(Number(item.confidence) * 100).toFixed(1)}%
                    </td>
                    <td>{item.model_version || "—"}</td>
                    <td>
                      {new Date(
                        item.created_at
                      ).toLocaleString()}
                    </td>
                    <td>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <button
                          className="d-view"
                          onClick={() => openCase(item.id)}
                        >
                          Details
                        </button>
                        <button
                          className="d-delete"
                          disabled={deletingId !== null}
                          onClick={() => handleDelete(item.id)}
                        >
                          {deletingId === item.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  function ComparePage() {
    const firstRecord = comparisonRecords[0];
    const secondRecord = comparisonRecords[1];

    function predictionName(item) {
      const code = String(
        item.class_name || item.predicted_class || ""
      ).toUpperCase();

      return CLASS_INFO[code] || item.class_name || code || "Unknown";
    }

    function scorePercent(item) {
      const value = Number(item.score ?? item.confidence ?? 0);
      return `${(value * 100).toFixed(1)}%`;
    }

    function predictionList(record) {
      return record?.top_predictions || [];
    }

    return (
      <>
        <section className="d-section" style={{ marginTop: 0 }}>
          <div className="d-section-head">
            <div>
              <h3>Analysis Comparison</h3>
              <span className="d-muted">
                Compare the model outputs of two saved analysis records.
              </span>
            </div>
            <span className="d-pill">Research tool</span>
          </div>

          <div className="d-feature-banner">
            <strong>Compare two saved analyses side by side</strong>
            <p>
              Select two different records to compare their predicted
              categories, model scores, dates and top-three outputs.
              This feature compares experimental model results; it
              does not assess changes in a person's skin or provide
              medical conclusions.
            </p>
          </div>

          {history.length < 2 ? (
            <div className="d-empty">
              <div className="d-empty-icon">⇄</div>
              <strong>Two analysis records are required</strong>
              <p>
                Complete at least two image analyses before using
                the comparison feature.
              </p>
              <button
                className="d-primary"
                onClick={startNewAnalysis}
              >
                Create a new analysis
              </button>
            </div>
          ) : (
            <>
              <div className="d-compare-selects">
                <div className="d-field">
                  <label htmlFor="compare-first">
                    First analysis
                  </label>
                  <select
                    id="compare-first"
                    className="d-input"
                    value={compareFirstId}
                    onChange={(event) => {
                      setCompareFirstId(event.target.value);
                      setComparisonRecords([]);
                      setCompareError("");
                    }}
                  >
                    <option value="">Select first record</option>
                    {history.map((item) => (
                      <option key={item.id} value={item.id}>
                        #{item.id} — {item.filename} (
                        {item.predicted_class})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="d-field">
                  <label htmlFor="compare-second">
                    Second analysis
                  </label>
                  <select
                    id="compare-second"
                    className="d-input"
                    value={compareSecondId}
                    onChange={(event) => {
                      setCompareSecondId(event.target.value);
                      setComparisonRecords([]);
                      setCompareError("");
                    }}
                  >
                    <option value="">Select second record</option>
                    {history.map((item) => (
                      <option key={item.id} value={item.id}>
                        #{item.id} — {item.filename} (
                        {item.predicted_class})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {compareError && (
                <div
                  className="d-error"
                  style={{ marginTop: 16 }}
                >
                  {compareError}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  marginTop: 20,
                }}
              >
                <button
                  className="d-primary"
                  onClick={compareAnalyses}
                  disabled={compareLoading}
                >
                  {compareLoading
                    ? "Loading comparison..."
                    : "Compare selected analyses →"}
                </button>

                <button
                  className="d-secondary"
                  onClick={() => {
                    setCompareFirstId("");
                    setCompareSecondId("");
                    setComparisonRecords([]);
                    setCompareError("");
                  }}
                >
                  Reset
                </button>
              </div>
            </>
          )}
        </section>

        {firstRecord && secondRecord && (
          <>
            <section className="d-section">
              <div className="d-section-head">
                <h3>Comparison overview</h3>
                <span className="d-pill">2 records</span>
              </div>

              <div className="d-compare-grid">
                {[firstRecord, secondRecord].map(
                  (record, index) => (
                    <div className="d-compare-card" key={record.id}>
                      <span className="d-muted">
                        {index === 0 ? "FIRST ANALYSIS" : "SECOND ANALYSIS"}
                      </span>

                      <h4>Analysis #{record.id}</h4>

                      <div className="d-compare-score">
                        {(Number(record.confidence) * 100).toFixed(2)}%
                      </div>

                      <strong>
                        {CLASS_INFO[record.predicted_class] ||
                          record.predicted_class}
                      </strong>

                      <div className="d-compare-meta">
                        <div>
                          Class code: {record.predicted_class}
                        </div>
                        <div>
                          File: {record.filename || "—"}
                        </div>
                        <div>
                          Date:{" "}
                          {record.created_at
                            ? new Date(
                                record.created_at
                              ).toLocaleString()
                            : "—"}
                        </div>
                        <div>
                          Model:{" "}
                          {record.model_version ||
                            MODEL_VERSION_FALLBACK}
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            </section>

            <section className="d-section">
              <div className="d-section-head">
                <h3>Top prediction comparison</h3>
              </div>

              <div className="d-compare-grid">
                {[firstRecord, secondRecord].map(
                  (record, index) => (
                    <div className="d-compare-card" key={record.id}>
                      <h4>
                        {index === 0 ? "First analysis" : "Second analysis"}
                      </h4>

                      {predictionList(record).length === 0 ? (
                        <p className="d-muted">
                          Top prediction details are not available
                          for this record.
                        </p>
                      ) : (
                        predictionList(record).map(
                          (item, predictionIndex) => (
                            <div
                              className="d-compare-row"
                              key={`${record.id}-${item.class_name || predictionIndex}`}
                            >
                              <strong>
                                {predictionIndex + 1}.{" "}
                                {predictionName(item)}
                              </strong>
                              <div className="d-score-track">
                                <div
                                  className="d-score-fill"
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.max(
                                        0,
                                        Number(
                                          item.score ??
                                            item.confidence ??
                                            0
                                        ) * 100
                                      )
                                    )}%`,
                                  }}
                                />
                              </div>
                              <span className="d-score-value">
                                {scorePercent(item)}
                              </span>
                            </div>
                          )
                        )
                      )}
                    </div>
                  )
                )}
              </div>

              <div className="d-disclaimer">
                These values are experimental model scores. They are
                not calibrated clinical probabilities and must not
                be used to diagnose, monitor or make treatment
                decisions.
              </div>
            </section>
          </>
        )}
      </>
    );
  }

  function CasePage() {
    if (!selectedCase) {
      return (
        <section className="d-section">
          No analysis selected.
        </section>
      );
    }

    return (
      <section className="d-section" style={{ marginTop: 0 }}>
        <div
          className="d-section-head"
          style={{ flexWrap: "wrap" }}
        >
          <div>
            <h3>Analysis record #{selectedCase.id}</h3>
            <span className="d-muted">
              {selectedCase.filename}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <button
              className="d-primary"
              onClick={() => downloadReport(selectedCase.id)}
            >
              ↓ Download PDF Report
            </button>

            <button
              className="d-secondary"
              onClick={() => setPage("history")}
            >
              ← Back to history
            </button>
          </div>
        </div>

        <div className="d-result-main">
          <div className="d-result-badge">AI</div>
          <div>
            <h3>
              {CLASS_INFO[selectedCase.predicted_class] ||
                selectedCase.predicted_class}
            </h3>
            <p>
              Model class code: {selectedCase.predicted_class}
            </p>
            <p style={{ marginTop: 5 }}>
              Highest model score:{" "}
              {(Number(selectedCase.confidence) * 100).toFixed(2)}%
            </p>
          </div>
        </div>

        <div className="d-info-grid">
          <div className="d-info-card">
            <strong>Model version</strong>
            <p>{selectedCase.model_version}</p>
          </div>
          <div className="d-info-card">
            <strong>Analysis status</strong>
            <p>{selectedCase.analysis_status}</p>
          </div>
          <div className="d-info-card">
            <strong>Date and time</strong>
            <p>
              {new Date(
                selectedCase.created_at
              ).toLocaleString()}
            </p>
          </div>
          <div className="d-info-card">
            <strong>Image filename</strong>
            <p>{selectedCase.filename}</p>
          </div>
        </div>

        <h4 style={{ fontSize: 18, margin: "25px 0 15px" }}>
          Top 3 model predictions
        </h4>

        {(selectedCase.top_predictions || []).map(
          (item, index) => (
            <div className="d-score-row" key={item.class_name}>
              <span>
                {index + 1}. {item.class_name}
              </span>
              <div className="d-score-track">
                <div
                  className="d-score-fill"
                  style={{
                    width: `${Math.min(
                      100,
                      Number(item.score) * 100
                    )}%`,
                  }}
                />
              </div>
              <span className="d-score-value">
                {(Number(item.score) * 100).toFixed(1)}%
              </span>
            </div>
          )
        )}

        <div className="d-disclaimer">
          DermAI is an experimental educational prototype. Its
          predictions are not medical diagnoses and must not be used
          to make treatment decisions. Consult a qualified
          dermatologist for medical evaluation.
        </div>
      </section>
    );
  }

  function PatientsPage() {
    const filteredPatients = patients.filter((patient) => {
      const query = patientSearch.trim().toLowerCase();

      if (!query) return true;

      return [
        patient.patient_code,
        patient.name,
        patient.gender,
        patient.notes,
      ].some((value) =>
        String(value || "").toLowerCase().includes(query)
      );
    });

    return (
      <>
        <section className="d-section" style={{ marginTop: 0 }}>
          <div className="d-section-head">
            <div>
              <h3>
                {editingPatientId
                  ? "Edit patient"
                  : "Register a patient"}
              </h3>
              <span className="d-muted">
                Maintain patient records for your DermAI analyses.
              </span>
            </div>

            {editingPatientId && (
              <button
                className="d-secondary"
                type="button"
                onClick={resetPatientForm}
              >
                Cancel edit
              </button>
            )}
          </div>

          {patientError && (
            <div
              className="d-error"
              style={{ marginBottom: 14 }}
            >
              {patientError}
            </div>
          )}

          {patientMessage && (
            <div
              className="d-success"
              style={{ marginBottom: 14 }}
            >
              {patientMessage}
            </div>
          )}

          <form onSubmit={savePatient}>
            <div className="d-patient-form">
              {!editingPatientId && (
                <div className="d-field">
                  <label htmlFor="patient-code">
                    Patient code
                  </label>
                  <input
                    id="patient-code"
                    className="d-input"
                    value={patientForm.patient_code}
                    onChange={(e) =>
                      setPatientForm({
                        ...patientForm,
                        patient_code: e.target.value,
                      })
                    }
                    minLength={2}
                    maxLength={40}
                    placeholder="e.g. PAT-001"
                    required
                  />
                </div>
              )}

              <div className="d-field">
                <label htmlFor="patient-name">
                  Patient name
                </label>
                <input
                  id="patient-name"
                  className="d-input"
                  value={patientForm.name}
                  onChange={(e) =>
                    setPatientForm({
                      ...patientForm,
                      name: e.target.value,
                    })
                  }
                  minLength={2}
                  maxLength={100}
                  placeholder="Enter patient name"
                  required
                />
              </div>

              <div className="d-field">
                <label htmlFor="patient-age">
                  Age (optional)
                </label>
                <input
                  id="patient-age"
                  className="d-input"
                  type="number"
                  min="0"
                  step="1"
                  value={patientForm.age}
                  onChange={(e) =>
                    setPatientForm({
                      ...patientForm,
                      age: e.target.value,
                    })
                  }
                  placeholder="Age in years"
                />
              </div>

              <div className="d-field">
                <label htmlFor="patient-gender">
                  Gender (optional)
                </label>
                <input
                  id="patient-gender"
                  className="d-input"
                  value={patientForm.gender}
                  onChange={(e) =>
                    setPatientForm({
                      ...patientForm,
                      gender: e.target.value,
                    })
                  }
                  placeholder="Enter gender (optional)"
                />
              </div>

              <div className="d-field full">
                <label htmlFor="patient-notes">
                  Notes (optional)
                </label>
                <textarea
                  id="patient-notes"
                  className="d-input"
                  rows="3"
                  value={patientForm.notes}
                  onChange={(e) =>
                    setPatientForm({
                      ...patientForm,
                      notes: e.target.value,
                    })
                  }
                  placeholder="Add relevant administrative notes"
                />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                marginTop: 18,
                flexWrap: "wrap",
              }}
            >
              <button
                className="d-primary"
                type="submit"
                disabled={patientSaving}
              >
                {patientSaving
                  ? "Saving..."
                  : editingPatientId
                    ? "Save changes"
                    : "Register patient"}
              </button>

              <button
                className="d-secondary"
                type="button"
                onClick={resetPatientForm}
              >
                Clear form
              </button>
            </div>
          </form>
        </section>

        <section className="d-section">
          <div
            className="d-section-head"
            style={{ flexWrap: "wrap" }}
          >
            <div>
              <h3>Patient records</h3>
              <span className="d-muted">
                {patients.length} registered patient
                {patients.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="d-patient-actions">
              <input
                className="d-input d-search"
                value={patientSearch}
                onChange={(e) =>
                  setPatientSearch(e.target.value)
                }
                placeholder="Search by code, name or gender"
              />

              <button
                className="d-primary"
                type="button"
                onClick={() =>
                  downloadCSV(
                    "DermAI_Patient_Records.csv",
                    patients.map((patient) => ({
                      Patient_Code: patient.patient_code,
                      Name: patient.name,
                      Age: patient.age,
                      Gender: patient.gender,
                      Notes: patient.notes,
                    }))
                  )
                }
              >
                ↓ Export CSV
              </button>

              <button
                className="d-secondary"
                type="button"
                onClick={() => loadPatients()}
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {patientsLoading ? (
            <div className="d-empty">
              Loading patient records...
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="d-empty">
              <div className="d-empty-icon">♙</div>
              <strong>
                {patients.length
                  ? "No matching patients"
                  : "No patients registered"}
              </strong>
              <p>
                {patients.length
                  ? "Try another search term."
                  : "Register a patient above to link them to an image analysis."}
              </p>
            </div>
          ) : (
            <div className="d-table-wrap">
              <table className="d-table">
                <thead>
                  <tr>
                    <th>Patient code</th>
                    <th>Name</th>
                    <th>Age</th>
                    <th>Gender</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredPatients.map((patient) => (
                    <tr key={patientIdOf(patient)}>
                      <td>
                        <span className="d-pill">
                          {patient.patient_code}
                        </span>
                      </td>
                      <td>{patient.name}</td>
                      <td>{patient.age ?? "—"}</td>
                      <td>{patient.gender || "—"}</td>
                      <td>{patient.notes || "—"}</td>
                      <td>
                        <div className="d-patient-actions">
                          <button
                            className="d-view"
                            type="button"
                            onClick={() => editPatient(patient)}
                          >
                            Edit
                          </button>

                          <button
                            className="d-delete"
                            type="button"
                            disabled={
                              patientDeletingId !== null
                            }
                            onClick={() => deletePatient(patient)}
                          >
                            {patientDeletingId ===
                            patientIdOf(patient)
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </>
    );
  }

  function AboutPage() {
    return (
      <section className="d-section" style={{ marginTop: 0 }}>
        <h3
          style={{
            font: "800 23px Manrope",
            marginTop: 0,
          }}
        >
          About DermAI
        </h3>

        <p className="d-muted">
          DermAI is an educational skin-image classification
          prototype developed to demonstrate a deep-learning
          inference workflow, image upload, authenticated user
          accounts and analysis history.
        </p>

        <div className="d-info-grid" style={{ marginTop: 20 }}>
          <div className="d-info-card">
            <strong>Deep-learning model</strong>
            <p>
              EfficientNetB0 converted to ONNX for local inference.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Image processing</strong>
            <p>
              RGB conversion, EXIF orientation correction and
              224 × 224 resizing.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Supported image formats</strong>
            <p>
              JPEG and PNG, with a 10 MB upload limit.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Prediction categories</strong>
            <p>
              ACK, BCC, MEL, NEV, SCC and SEK.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Backend technology</strong>
            <p>
              Python, FastAPI, SQLite and ONNX Runtime.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Frontend technology</strong>
            <p>React and Vite.</p>
          </div>

          <div className="d-info-card">
            <strong>Analysis comparison</strong>
            <p>
              Side-by-side comparison of saved model outputs and
              top-three prediction scores.
            </p>
          </div>

          <div className="d-info-card">
            <strong>Research workspace</strong>
            <p>
              User accounts, patient records, analysis history,
              analytics and PDF reports.
            </p>
          </div>
        </div>

        <div className="d-disclaimer" style={{ marginTop: 20 }}>
          Important limitation: the model's test accuracy was
          approximately 45.55% on the project's held-out test set.
          Its outputs are experimental model scores, not calibrated
          clinical probabilities. This application must not be used
          for diagnosis, screening or treatment decisions.
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <>
        <style>{styles}</style>
        <div className="d-app">{AuthScreen()}</div>
      </>
    );
  }

  const pageTitle = {
    overview: "Overview",
    analyze: "New image analysis",
    history: "Analysis history",
    compare: "Analysis comparison",
    patients: "Patient management",
    case: "Analysis details",
    about: "About DermAI",
  }[page] || "DermAI";

  return (
    <>
      <style>{styles}</style>

      <div className="d-app">
        <div className="d-mobile-head">
          <Brand />
          <button
            className="d-secondary"
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>

        <div className="d-mobile-nav">{navigation()}</div>

        <div className="d-layout">
          <aside className="d-sidebar">
            <Brand />
            <div className="d-nav-label">Workspace</div>
            {navigation()}

            <div className="d-side-bottom">
              <div className="d-user-mini">
                <div className="d-avatar">
                  {user.name?.charAt(0)?.toUpperCase() || "U"}
                </div>

                <div style={{ minWidth: 0 }}>
                  <div className="d-user-name">
                    {user.name}
                  </div>
                  <div className="d-user-email">
                    {user.email}
                  </div>
                </div>
              </div>

              <button
                className="d-nav"
                onClick={handleLogout}
              >
                <span className="d-nav-icon">↪</span>
                Sign out
              </button>
            </div>
          </aside>

          <main className="d-main">
            <header className="d-topbar">
              <div>
                <h1>{pageTitle}</h1>
                <p>Your personal DermAI research workspace</p>
              </div>

              <div className="d-top-actions">
                <span className="d-online">
                  ● API {apiStatus}
                </span>
                <button
                  className="d-secondary"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </div>
            </header>

            {page === "overview" && OverviewPage()}
            {page === "analyze" && AnalyzePage()}
            {page === "history" && HistoryPage()}
            {page === "compare" && ComparePage()}
            {page === "patients" && PatientsPage()}
            {page === "case" && CasePage()}
            {page === "about" && AboutPage()}

            <div className="d-footer">
              DermAI · Educational prototype · Not intended for
              medical diagnosis
            </div>
          </main>
        </div>
      </div>
    </>
  );
}

export default App;