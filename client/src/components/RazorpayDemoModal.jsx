import { useState } from 'react';
import { LuBuilding2, LuCheck, LuCreditCard, LuLock, LuQrCode, LuShieldCheck, LuSmartphone } from 'react-icons/lu';
import { Badge, Button, Field, Input, Modal, cx } from './ui';
import { fmtMoney } from '../lib/hooks';

const METHODS = [
  ['upi', 'UPI / QR', LuSmartphone],
  ['card', 'Card', LuCreditCard],
  ['netbanking', 'Netbanking', LuBuilding2],
];

const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank'];

/**
 * Razorpay-style interactive Sandbox Checkout modal used automatically when
 * RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured yet (e.g. during KYC setup).
 */
export default function RazorpayDemoModal({ order, onCancel, onConfirm }) {
  const [method, setMethod] = useState('upi');
  const [upiId, setUpiId] = useState('student@okaxis');
  const [bank, setBank] = useState(BANKS[0]);
  const [busy, setBusy] = useState(false);

  const inr = Math.round((order.amount || 0) / 100);

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 750));
      await onConfirm({
        provider: 'demo',
        orderId: order.orderId,
        courseId: order.courseId,
        demoToken: order.demoToken,
        method,
      });
    } catch {
      setBusy(false);
    }
  };

  return (
    <Modal title="Razorpay Checkout" onClose={() => !busy && onCancel()}>
      <div
        className="card mb"
        style={{
          backgroundImage: 'linear-gradient(145deg, rgba(255,255,255,.16), transparent 60%), var(--grad)',
          color: '#fff',
          border: 0,
        }}
      >
        <div className="row between wrap gap-sm">
          <div>
            <div className="tiny" style={{ opacity: .88, textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 700 }}>
              EduStack Trusted Business
            </div>
            <h3 style={{ color: '#fff', margin: '4px 0 0' }}>{order.courseName}</h3>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ font: '800 1.65rem var(--display)', lineHeight: 1 }}>{fmtMoney(inr)}</div>
            <span className="badge" style={{ marginTop: 6, background: 'rgba(255,255,255,.22)', color: '#fff', borderColor: 'rgba(255,255,255,.35)' }}>
              Test / Demo UI
            </span>
          </div>
        </div>
        <div className="row gap-sm tiny mt" style={{ opacity: .9 }}>
          <LuShieldCheck /> Order {order.orderId} · {order.prefill?.email}
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Payment method" style={{ width: '100%' }}>
        {METHODS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="tab"
            style={{ flex: 1, justifyContent: 'center' }}
            aria-selected={method === id}
            onClick={() => setMethod(id)}
          >
            <Icon /> {label}
          </button>
        ))}
      </div>

      <form onSubmit={pay}>
        {method === 'upi' && (
          <div className="row gap wrap mb" style={{ alignItems: 'center' }}>
            <div
              className="card"
              style={{
                padding: 14,
                display: 'grid',
                placeItems: 'center',
                minWidth: 112,
                background: 'var(--glass-subtle)',
              }}
              aria-hidden="true"
            >
              <LuQrCode size={72} style={{ color: 'var(--ink)' }} />
              <span className="tiny muted mt">Scan UPI QR</span>
            </div>
            <div className="grow" style={{ minWidth: 200 }}>
              <Field label="UPI ID / VPA">
                <Input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okaxis" required />
              </Field>
              <div className="row gap-sm wrap">
                {['GPay', 'PhonePe', 'Paytm'].map((app) => (
                  <Badge key={app} tone="brand">{app}</Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {method === 'card' && (
          <div className="col">
            <Field label="Test card number">
              <Input defaultValue="4242 4242 4242 4242" readOnly />
            </Field>
            <div className="grid g2" style={{ gap: 10 }}>
              <Field label="Expiry"><Input defaultValue="12/29" readOnly /></Field>
              <Field label="CVV"><Input defaultValue="424" readOnly /></Field>
            </div>
          </div>
        )}

        {method === 'netbanking' && (
          <div className="grid g2 mb" style={{ gap: 8 }}>
            {BANKS.map((b) => (
              <button
                key={b}
                type="button"
                className={cx('option', bank === b && 'sel')}
                style={{ marginBottom: 0, justifyContent: 'space-between', fontSize: '.86rem' }}
                onClick={() => setBank(b)}
              >
                <span>{b}</span>
                {bank === b && <LuCheck style={{ color: 'var(--brand)' }} />}
              </button>
            ))}
          </div>
        )}

        <p className="tiny muted" style={{ marginBottom: 14 }}>
          Demo fallback mode active (no real money charged). Add Razorpay keys anytime to switch to live checkout.
        </p>

        <div className="row between gap wrap">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="submit" size="lg" loading={busy} icon={LuLock}>
            {busy ? 'Authorizing payment…' : `Pay ${fmtMoney(inr)}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
