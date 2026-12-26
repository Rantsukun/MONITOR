import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

const HERO_IMAGE_PATH = '/src/assets/images/tbm_hero_portal_1798178535336.jpg';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(null);
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the sign-in window. Please allow popups and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left sign-in panel */}
      <div className="lg:col-span-5 flex flex-col justify-between px-8 py-10 sm:px-14 lg:px-16 bg-white border-r border-[#E2E6EB]">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-[#14191F] whitespace-nowrap shrink-0">
            TBM Fleet Ledger
          </span>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <p className="text-xs font-medium text-[#D95D24] tracking-wide mb-3">
            Tunnel Equipment Tracking
          </p>
          <h1
            className="font-display text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] font-semibold tracking-tight text-[#14191F] mb-5"
            style={{ textWrap: 'balance' }}
          >
            Track every TBM from received date to transfer.
          </h1>
          <p className="text-[15px] leading-relaxed text-[#4F5A66] mb-8">
            Keep an accurate ledger of which tunneling project each machine is assigned to, when it
            arrived on site, when it is scheduled to transfer out, and its full movement history.
          </p>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-md bg-[#1B2A38] text-white text-sm font-medium hover:bg-[#243749] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D24]"
          >
            <span>{signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="mt-10 pt-8 border-t border-[#E2E6EB] grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
            <div>
              <div className="font-semibold text-[#14191F] mb-1">Project Ledger</div>
              <div className="text-xs text-[#6E7B88] leading-relaxed">
                Assign TBMs across drives or hold units in the Workshop.
              </div>
            </div>
            <div>
              <div className="font-semibold text-[#14191F] mb-1">Date Control</div>
              <div className="text-xs text-[#6E7B88] leading-relaxed">
                Log received and transfer dates with live duration counts.
              </div>
            </div>
            <div>
              <div className="font-semibold text-[#14191F] mb-1">Audit History</div>
              <div className="text-xs text-[#6E7B88] leading-relaxed">
                Every reassignment saves a permanent transfer entry.
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#6E7B88]">
          Private workspace · Records are synced securely to your account.
        </div>
      </div>

      {/* Right editorial visual panel */}
      <div className="hidden lg:block lg:col-span-7 relative overflow-hidden bg-[#1B2A38]">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Tunnel Boring Machine cutterhead inside a precast concrete tunnel portal"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1B2A38] via-[#273849] to-[#0F172A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E141B]/85 via-[#0E141B]/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 max-w-xl text-white">
          <p className="text-sm font-mono tabular-nums text-white/80 mb-2">
            EPB Shield · Slurry Shield · Double Shield · Hard Rock Gripper
          </p>
          <p className="font-display text-2xl font-medium leading-snug text-white">
            One clear source of truth for shaft mobilization dates, machine transfers, and project
            schedules.
          </p>
        </div>
      </div>
    </div>
  );
}
