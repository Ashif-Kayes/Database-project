import "./App.css";
import { useEffect, useState } from "react";
import Welcome from "./Welcome";
import Auth from "./Auth";
import LoanModal from "./LoanModal";
import LoanRequestsView from "./LoanRequestsView";
import ATMModal from "./ATMModal";
import CardAuthModal from "./CardAuthModal";
import SetCardPasswordModal from "./SetCardPasswordModal";
import TransactionModal from "./TransactionModal";
import TransactionRequestsView from "./TransactionRequestsView";
import TransactionHistory from "./TransactionHistory";
import MyAccount from "./MyAccount";
import CustomerManagement from "./CustomerManagement";
import EmployeeDirectory from "./EmployeeDirectory";
import BalanceTransferModal from "./BalanceTransferModal";

function MainApp({ backendStatus, user, onLogout }) {
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [showTransactionHistory, setShowTransactionHistory] = useState(false);
  const [showTransactionRequests, setShowTransactionRequests] = useState(false);
  const [showATMModal, setShowATMModal] = useState(false);
  const [showCardAuth, setShowCardAuth] = useState(false);
  const [showSetCardPwd, setShowSetCardPwd] = useState(false);
  const [atmCardId, setAtmCardId] = useState(null);
  const [showMyAccount, setShowMyAccount] = useState(false);
  const [showBalanceTransfer, setShowBalanceTransfer] = useState(false);
  const [showCustomerMgmt, setShowCustomerMgmt] = useState(false);
  const [showEmployeeDir, setShowEmployeeDir] = useState(false);

  // If an employee opened a full admin view, render only that view full-screen
  if (user?.role === 'employee' && (showCustomerMgmt || showRequests || showTransactionRequests || showTransactionHistory || showEmployeeDir)) {
    if (showCustomerMgmt) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <CustomerManagement onClose={() => setShowCustomerMgmt(false)} />
      </div>
    );
    if (showRequests) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <LoanRequestsView approverId={user?.employee_id} onClose={() => setShowRequests(false)} onLogout={onLogout} />
      </div>
    );
    if (showTransactionRequests) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <TransactionRequestsView approverId={user?.employee_id} onClose={() => setShowTransactionRequests(false)} onLogout={onLogout} />
      </div>
    );
    if (showTransactionHistory) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <TransactionHistory onClose={() => setShowTransactionHistory(false)} />
      </div>
    );
    if (showEmployeeDir) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <EmployeeDirectory onClose={() => setShowEmployeeDir(false)} />
      </div>
    );
    
  }

  // If a customer opened any modal, render only that modal full-screen (hide the welcome/header)
  if (user?.role === 'customer' && (showLoanModal || showTransactionModal || showMyAccount || showATMModal || showCardAuth || showSetCardPwd || showBalanceTransfer || showTransactionHistory)) {
    if (showLoanModal) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <LoanModal customerId={user?.customer_id} onClose={() => setShowLoanModal(false)} onLogout={onLogout} />
      </div>
    );
    if (showTransactionModal) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <TransactionModal customerId={user?.customer_id} onClose={() => setShowTransactionModal(false)} />
      </div>
    );
    if (showMyAccount) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <MyAccount customerId={user?.customer_id} onClose={() => setShowMyAccount(false)} />
      </div>
    );
    if (showATMModal) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <ATMModal customerId={user?.customer_id} cardId={atmCardId} onClose={() => { setShowATMModal(false); setAtmCardId(null); }} />
      </div>
    );
    if (showCardAuth) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <CardAuthModal
          customerId={user?.customer_id}
          onCardAuth={(cardId) => { setAtmCardId(cardId); setShowCardAuth(false); setShowATMModal(true); }}
          onSetPassword={() => { setShowCardAuth(false); setShowSetCardPwd(true); }}
          onClose={() => setShowCardAuth(false)}
        />
      </div>
    );
    if (showSetCardPwd) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <SetCardPasswordModal
          customerId={user?.customer_id}
          onDone={(cardId) => { setShowSetCardPwd(false); setShowCardAuth(true); }}
          onClose={() => { setShowSetCardPwd(false); setShowCardAuth(true); }}
        />
      </div>
    );
    if (showBalanceTransfer) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <BalanceTransferModal customerId={user?.customer_id} onClose={() => setShowBalanceTransfer(false)} onSuccess={(data) => { console.log('transfer success', data); }} />
      </div>
    );
    if (showTransactionHistory) return (
      <div style={{ minHeight: '100vh', background: '#0f1724', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <TransactionHistory customerId={user?.customer_id} onClose={() => setShowTransactionHistory(false)} />
      </div>
    );
  }

  return (
    <div className="App">
      <header className={`App-header ${user?.role === "employee" ? "employee" : ""}`}>
        {/* Employee: show welcome at top, hide backend status, buttons centered, logout below */}
        {user?.role === "employee" ? (
          <>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100vh', alignItems: 'center', justifyContent: 'center', padding: '28px 8px', gap: 48 }}>
              <div style={{ width: '100%', textAlign: 'center', marginTop: 24 }}>
                <p className="reveal" style={{ margin: 0, fontSize: '2.2rem' }}>
                  Welcome, <strong>{user?.role || "user"}</strong>{' '}{user?.employee_id}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(160px, 1fr))', gap: 12, width: 640, maxWidth: '90%' }}>
                  <button className="primary-btn btn-slide animate" style={{ animationDelay: '120ms' }} onClick={() => setShowRequests(true)}>View loan requests</button>
                  <button className="primary-btn btn-slide animate" style={{ animationDelay: '260ms' }} onClick={() => setShowCustomerMgmt(true)}>Customer management</button>
                  <button className="primary-btn btn-slide animate" style={{ animationDelay: '420ms' }} onClick={() => setShowTransactionRequests(true)}>View transaction requests</button>
                  <button className="primary-btn btn-slide animate" style={{ animationDelay: '560ms' }} onClick={() => setShowTransactionHistory(true)}>Transaction History</button>
                  <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'center' }}>
                    <button className="primary-btn btn-slide animate" style={{ animationDelay: '760ms' }} onClick={() => setShowEmployeeDir(true)}>Employee Directory</button>
                  </div>
                </div>
              </div>

              <div style={{ width: '100%', display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
                <button className="link-btn" onClick={() => onLogout && onLogout()}>Logout</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100vh', alignItems: 'center', justifyContent: 'center', padding: '28px 8px', gap: 48 }}>
              <div style={{ width: '100%', textAlign: 'center', marginTop: 24 }}>
                <p className="reveal" style={{ margin: 0, fontSize: '2.2rem' }}>
                  Welcome, <strong>{user?.role || "user"}</strong>{' '}{user?.customer_id || user?.employee_id}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center' }}>
                {user?.role === "customer" && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(140px, 1fr))', gap: 12, width: 560, maxWidth: '90%' }}>
                    <button className="primary-btn btn-slide animate" style={{ animationDelay: '120ms' }} onClick={() => setShowLoanModal(true)}>Request a loan</button>
                    <button className="primary-btn btn-slide animate" style={{ animationDelay: '260ms' }} onClick={() => setShowCardAuth(true)}>ATM Transactions</button>
                    <button className="primary-btn btn-slide animate" style={{ animationDelay: '420ms' }} onClick={() => setShowTransactionModal(true)}>Transaction</button>
                    <button className="primary-btn btn-slide animate" style={{ animationDelay: '560ms' }} onClick={() => setShowMyAccount(true)}>My Account</button>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'center' }}>
                      <button className="primary-btn btn-slide animate" style={{ animationDelay: '760ms' }} onClick={() => setShowBalanceTransfer(true)}>Balance Transfer</button>
                    </div>
                  </div>
                )}
              </div>

              <div style={{ width: '100%', display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
                <button className="link-btn" onClick={() => onLogout && onLogout()}>Logout</button>
              </div>
            </div>
          </>
        )}

        {showLoanModal && (
          <LoanModal
            customerId={user?.customer_id}
            onClose={() => setShowLoanModal(false)}
            onLogout={onLogout}
          />
        )}
        {showTransactionModal && (
          <TransactionModal customerId={user?.customer_id} onClose={() => setShowTransactionModal(false)} />
        )}
        {showTransactionHistory && (
          <TransactionHistory customerId={user?.customer_id} onClose={() => setShowTransactionHistory(false)} />
        )}
        {showCardAuth && (
          <CardAuthModal
            customerId={user?.customer_id}
            onCardAuth={(cardId) => { setAtmCardId(cardId); setShowCardAuth(false); setShowATMModal(true); }}
            onSetPassword={() => { setShowCardAuth(false); setShowSetCardPwd(true); }}
            onClose={() => setShowCardAuth(false)}
          />
        )}
        {showSetCardPwd && (
          <SetCardPasswordModal
            customerId={user?.customer_id}
            onDone={(cardId) => { setShowSetCardPwd(false); setShowCardAuth(true); }}
            onClose={() => { setShowSetCardPwd(false); setShowCardAuth(true); }}
          />
        )}
        {showATMModal && (
          <ATMModal
            customerId={user?.customer_id}
            cardId={atmCardId}
            onClose={() => { setShowATMModal(false); setAtmCardId(null); }}
          />
        )}

        {showMyAccount && (
          <MyAccount customerId={user?.customer_id} onClose={() => setShowMyAccount(false)} />
        )}

        {showBalanceTransfer && (
          <BalanceTransferModal customerId={user?.customer_id} onClose={() => setShowBalanceTransfer(false)} onSuccess={(data) => { console.log('transfer success', data); }} />
        )}

        {showRequests && (
          <LoanRequestsView
            approverId={user?.employee_id}
            onClose={() => setShowRequests(false)}
            onLogout={onLogout} // ✅ fixed here
          />
        )}
        {showTransactionRequests && (
          <TransactionRequestsView approverId={user?.employee_id} onClose={() => setShowTransactionRequests(false)} onLogout={onLogout} />
        )}
        {showCustomerMgmt && (
          <CustomerManagement onClose={() => setShowCustomerMgmt(false)} />
        )}
        {showEmployeeDir && (
          <div style={{ position:'fixed', left:0, top:0, right:0, bottom:0, background:'rgba(6,7,12,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:2000 }}>
            <EmployeeDirectory onClose={() => setShowEmployeeDir(false)} />
          </div>
        )}
      </header>
    </div>
  );
}

function App() {
  const [backendStatus, setBackendStatus] = useState("unknown");
  const [started, setStarted] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const res = await fetch("/health"); // proxied in dev to backend
        const data = await res.json();
        setBackendStatus(data.status === "ok" && data.db ? "ok" : "degraded");
      } catch (e) {
        setBackendStatus("down");
      }
    };
    fetchHealth();
  }, []);

  if (!started) return <Welcome onStart={() => setStarted(true)} />;

  if (!user) return <Auth onAuth={(u) => setUser(u)} />;

  const handleLogout = () => setUser(null); // ✅ this is passed down

  return (
    <MainApp
      backendStatus={backendStatus}
      user={user}
      onLogout={handleLogout}
    />
  );
}

export default App;
