import React, { useState, useEffect } from 'react';
import { Layers, RefreshCw, CheckCircle2, ShieldCheck, Check, Database, Workflow, LayoutGrid } from 'lucide-react';
import logoImg from '../../assets/logo.png';
import { useBranding } from '../../context/BrandingContext';

const INIT_STEPS = [
  { id: 'db', label: 'Connecting to showroom database', icon: Database, threshold: 30 },
  { id: 'schema', label: 'Syncing dynamic fields & lead pipeline', icon: Workflow, threshold: 65 },
  { id: 'workspace', label: 'Preparing executive workspace', icon: LayoutGrid, threshold: 92 },
];

export const AppLoadingScreen = ({
  statusMessage = 'Connecting to showroom database...',
  onRetry,
  onBypass,
  isTakingLong = false,
}) => {
  const brandingCtx = useBranding();
  const brandName = brandingCtx?.appShortName || brandingCtx?.appName || 'Vasantham CRM';
  const brandTagline = brandingCtx?.tagline || 'Tiles & Sanitary Wares • Showroom Suite';
  const accentColor = brandingCtx?.primaryColor || '#2563EB';
  const customLogo = brandingCtx?.logoImage;

  const [progress, setProgress] = useState(24);
  const [dynamicMsg, setDynamicMsg] = useState('Connecting to showroom database...');

  useEffect(() => {
    const t1 = setTimeout(() => {
      setProgress(56);
      setDynamicMsg('Syncing dynamic fields & lead pipeline...');
    }, 350);

    const t2 = setTimeout(() => {
      setProgress(84);
      setDynamicMsg('Loading KPI metrics & team targets...');
    }, 900);

    const t3 = setTimeout(() => {
      setProgress(97);
      setDynamicMsg('Preparing executive workspace...');
    }, 1500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: '#F8FAFC',
        backgroundImage: `
          radial-gradient(circle at 50% 0%, rgba(37, 99, 235, 0.08) 0%, transparent 58%),
          linear-gradient(to right, rgba(226, 232, 240, 0.45) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(226, 232, 240, 0.45) 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 36px 36px, 36px 36px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999999,
        fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        userSelect: 'none',
        padding: '20px',
        overflowY: 'auto',
        boxSizing: 'border-box',
      }}
    >
      <style>{`
        @keyframes splashSweep {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes shimmerSweep {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(260%); }
        }
        @keyframes liveDotPulse {
          0%, 100% { transform: scale(1); opacity: 0.75; }
          50% { transform: scale(1.25); opacity: 1; }
        }
        @keyframes cardFadeInUp {
          from { opacity: 0; transform: translateY(12px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {/* Main Executive Splash Card */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          margin: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          animation: 'cardFadeInUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      >
        <div
          style={{
            width: '100%',
            backgroundColor: '#FFFFFF',
            borderRadius: '22px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 20px 50px -15px rgba(15, 23, 42, 0.1), 0 0 0 1px rgba(15, 23, 42, 0.02)',
            overflow: 'hidden',
          }}
        >
          {/* Top Brand Accent Bar */}
          <div
            style={{
              height: '4px',
              width: '100%',
              background: `linear-gradient(90deg, ${accentColor} 0%, #0EA5E9 55%, #10B981 100%)`,
            }}
          />

          <div style={{ padding: '32px 28px 26px', textAlign: 'center' }}>
            {/* Single-Ring Precision Brand Emblem */}
            <div
              style={{
                position: 'relative',
                width: '78px',
                height: '78px',
                margin: '0 auto 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '22px',
                  border: '2px solid #E2E8F0',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: '-1px',
                  borderRadius: '22px',
                  border: '2px solid transparent',
                  borderTopColor: accentColor,
                  borderRightColor: '#10B981',
                  animation: 'splashSweep 1.6s linear infinite',
                }}
              />

              <div
                style={{
                  width: '62px',
                  height: '62px',
                  borderRadius: '16px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  padding: '8px',
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <img
                  src={customLogo || logoImg}
                  alt="Showroom Logo"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                  }}
                />
                <div
                  style={{
                    display: 'none',
                    width: '100%',
                    height: '100%',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: accentColor,
                  }}
                >
                  <Layers size={28} />
                </div>
              </div>
            </div>

            {/* Brand Heading */}
            <h1
              style={{
                fontSize: '21px',
                fontWeight: '800',
                color: '#0F172A',
                margin: '0 0 4px',
                letterSpacing: '-0.025em',
              }}
            >
              {brandName}
            </h1>
            <p
              style={{
                fontSize: '12.5px',
                color: '#64748B',
                margin: '0 0 22px',
                fontWeight: '600',
              }}
            >
              {brandTagline}
            </p>

            {/* Progress Track + Percentage */}
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '7px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  color: '#475569',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: '#10B981',
                      animation: 'liveDotPulse 1.6s ease-in-out infinite',
                      display: 'inline-block',
                    }}
                  />
                  <span>{statusMessage || dynamicMsg}</span>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', color: accentColor, fontWeight: '800' }}>
                  {progress}%
                </span>
              </div>

              <div
                style={{
                  width: '100%',
                  height: '7px',
                  backgroundColor: '#F1F5F9',
                  borderRadius: '999px',
                  overflow: 'hidden',
                  border: '1px solid #E2E8F0',
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${progress}%`,
                    background: `linear-gradient(90deg, ${accentColor} 0%, #0EA5E9 55%, #10B981 100%)`,
                    borderRadius: '999px',
                    transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      width: '56px',
                      background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent)',
                      animation: 'shimmerSweep 1.4s ease infinite',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Clean Initialization Milestones */}
            <div
              style={{
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                textAlign: 'left',
              }}
            >
              {INIT_STEPS.map((step) => {
                const Icon = step.icon;
                const completed = progress >= step.threshold;
                return (
                  <div
                    key={step.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '12px',
                      fontWeight: completed ? '700' : '600',
                      color: completed ? '#0F172A' : '#64748B',
                      transition: 'color 0.25s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '7px',
                          backgroundColor: completed ? '#ECFDF5' : '#FFFFFF',
                          border: `1px solid ${completed ? '#A7F3D0' : '#E2E8F0'}`,
                          color: completed ? '#059669' : '#94A3B8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {completed ? <Check size={12} strokeWidth={3} /> : <Icon size={12} />}
                      </div>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {step.label}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: '800',
                        color: completed ? '#059669' : '#94A3B8',
                        flexShrink: 0,
                      }}
                    >
                      {completed ? 'Ready' : 'Loading'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Taking Long / Recovery Controls */}
            {isTakingLong && (
              <div
                style={{
                  marginTop: '18px',
                  paddingTop: '14px',
                  borderTop: '1px solid #F1F5F9',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  animation: 'cardFadeInUp 0.25s ease forwards',
                }}
              >
                <p style={{ margin: 0, fontSize: '11.5px', color: '#64748B', fontWeight: '600' }}>
                  Taking longer than usual to connect to local CRM services.
                </p>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      style={{
                        backgroundColor: '#F8FAFC',
                        color: '#334155',
                        border: '1px solid #CBD5E1',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <RefreshCw size={13} />
                      <span>Retry Server</span>
                    </button>
                  )}
                  {onBypass && (
                    <button
                      type="button"
                      onClick={onBypass}
                      style={{
                        background: `linear-gradient(135deg, ${accentColor} 0%, #1D4ED8 100%)`,
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '8px 16px',
                        borderRadius: '10px',
                        fontSize: '12px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      <span>Open CRM</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* In-flow Footer Badge (never overlaps card on compact 600px heights) */}
        <div
          style={{
            marginTop: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            color: '#64748B',
            fontSize: '12px',
            fontWeight: '600',
          }}
        >
          <ShieldCheck size={15} color={accentColor} />
          <span>Local Showroom Workspace Ready</span>
        </div>
      </div>
    </div>
  );
};
