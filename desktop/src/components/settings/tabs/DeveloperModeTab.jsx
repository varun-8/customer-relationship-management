import React from 'react';
import { Terminal, Lock, Sparkles, Eye, EyeOff, RefreshCw, Save, Key } from 'lucide-react';

export const DeveloperModeTab = ({
  onLockAndExit,
  aiConfig,
  activeAiTab,
  setActiveAiTab,
  openAiApiKeyInput,
  setOpenAiApiKeyInput,
  showOpenAiKey,
  setShowOpenAiKey,
  openAiModelInput,
  setOpenAiModelInput,
  isOpenAiCustomModel,
  setIsOpenAiCustomModel,
  openAiCustomModelInput,
  setOpenAiCustomModelInput,
  aiApiKeyInput,
  setAiApiKeyInput,
  showAiKey,
  setShowAiKey,
  aiModelInput,
  setAiModelInput,
  isCustomModel,
  setIsCustomModel,
  customModelInput,
  setCustomModelInput,
  aiSaveSuccess,
  aiTestResult,
  testingAi,
  savingAi,
  onTestAiConnection,
  onSaveAiConfig,
  devKeyInput,
  setDevKeyInput,
  showDevKey,
  setShowDevKey,
  wipingData,
  wipeSuccess,
  wipeError,
  onWipeDatabase,
}) => (
  <div role="tabpanel" id="panel-dev" aria-labelledby="tab-dev" className="settings-stack">
    <div className="dev-banner">
      <div className="settings-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="dev-banner-icon">
            <Terminal size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ fontSize: 18, fontWeight: 900, color: '#F8FAFC', margin: 0 }}>Developer Mode</h2>
              <span style={{ fontSize: 11, fontWeight: 800, backgroundColor: '#0284C7', color: '#FFFFFF', padding: '2px 8px', borderRadius: 6 }}>
                DEV UNLOCKED
              </span>
            </div>
            <p style={{ fontSize: 12.5, color: '#94A3B8', margin: '4px 0 0' }}>
              Activated via 5-click sequence on Settings &amp; System Configuration header. Allows developer database purge and environment operations.
            </p>
          </div>
        </div>

        <button type="button" onClick={onLockAndExit} className="dev-lock-btn" title="Lock developer mode and return to showroom identity">
          <Lock size={14} />
          <span>Lock &amp; Hide Developer Mode</span>
        </button>
      </div>
    </div>

    <div className="dev-ai-card">
      <div className="settings-row" style={{ alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg, #10A37F 0%, #6366F1 100%)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Sparkles size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 800, color: '#1E293B', margin: 0 }}>
                AI Strategic Intelligence &amp; Model Settings
              </h3>
              <span className={(activeAiTab === 'openai' ? aiConfig.hasOpenAiKey : aiConfig.hasApiKey) ? 'settings-ok-pill' : 'settings-warn-pill'}>
                {activeAiTab === 'openai'
                  ? (aiConfig.hasOpenAiKey ? `OpenAI Configured (${aiConfig.maskedOpenAiKey || 'Saved'})` : 'OpenAI Key Missing')
                  : (aiConfig.hasApiKey ? `Gemini Configured (${aiConfig.maskedKey || 'Saved'})` : 'Gemini Key Missing')}
              </span>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '3px 0 0' }}>
              Powers automated Lost Sales intelligence reports and 1-click ChatGPT.com executive exports.
            </p>
          </div>
        </div>

        <div className="dev-provider-switch">
          <button
            type="button"
            onClick={() => setActiveAiTab('openai')}
            className={`dev-provider-btn ${activeAiTab === 'openai' ? 'is-openai' : ''}`}
            aria-pressed={activeAiTab === 'openai'}
          >
            <span>ChatGPT (OpenAI)</span>
            {aiConfig.provider === 'openai' && (
              <span style={{ fontSize: 9, background: 'rgba(255,255,255,0.25)', padding: '1px 5px', borderRadius: 4 }}>ACTIVE</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveAiTab('gemini')}
            className={`dev-provider-btn ${activeAiTab === 'gemini' ? 'is-gemini' : ''}`}
            aria-pressed={activeAiTab === 'gemini'}
          >
            <span>Google Gemini</span>
            {aiConfig.provider === 'gemini' && (
              <span style={{ fontSize: 9, background: 'rgba(255,255,255,0.25)', padding: '1px 5px', borderRadius: 4 }}>ACTIVE</span>
            )}
          </button>
        </div>
      </div>

      {aiSaveSuccess && (
        <div className="settings-alert-success">
          AI Configuration saved successfully! Active engine set to {activeAiTab === 'openai' ? 'OpenAI ChatGPT' : 'Google Gemini'}.
        </div>
      )}

      {aiTestResult && (
        <div className={aiTestResult.success ? 'settings-alert-success' : 'settings-alert-error'}>
          {aiTestResult.message}
        </div>
      )}

      {activeAiTab === 'openai' ? (
        <div className="settings-grid-auto">
          <div>
            <label className="form-label" htmlFor="openai-key-input">OpenAI API Key (ChatGPT)</label>
            <div className="dev-key-input-wrap">
              <input
                id="openai-key-input"
                type={showOpenAiKey ? 'text' : 'password'}
                placeholder={aiConfig.hasOpenAiKey ? `Current: ${aiConfig.maskedOpenAiKey} (Enter new to replace)` : 'sk-proj-...'}
                value={openAiApiKeyInput}
                onChange={(e) => setOpenAiApiKeyInput(e.target.value)}
                className="dev-key-input"
              />
              <button
                type="button"
                onClick={() => setShowOpenAiKey(!showOpenAiKey)}
                className="dev-key-eye"
                aria-label={showOpenAiKey ? 'Hide OpenAI API key' : 'Show OpenAI API key'}
              >
                {showOpenAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
              Get an API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" style={{ color: '#0284C7', textDecoration: 'underline' }}>OpenAI Platform</a>.
            </span>
          </div>

          <div>
            <label className="form-label" htmlFor="openai-model-select">OpenAI Model</label>
            <select
              id="openai-model-select"
              value={isOpenAiCustomModel ? 'custom' : openAiModelInput}
              onChange={(e) => {
                if (e.target.value === 'custom') {
                  setIsOpenAiCustomModel(true);
                  if (openAiCustomModelInput.trim()) setOpenAiModelInput(openAiCustomModelInput.trim());
                } else {
                  setIsOpenAiCustomModel(false);
                  setOpenAiModelInput(e.target.value);
                }
              }}
              className="dev-select"
            >
              <option value="gpt-4o-mini">gpt-4o-mini (Fast, cost-effective, recommended)</option>
              <option value="gpt-4o">gpt-4o (Flagship reasoning &amp; deep intelligence)</option>
              <option value="o3-mini">o3-mini (Advanced strategic reasoning)</option>
              <option value="o1-mini">o1-mini (Specialized reasoning model)</option>
              <option value="custom">⚙️ Custom Model (Enter your own OpenAI model)...</option>
            </select>
            {isOpenAiCustomModel && (
              <input
                type="text"
                aria-label="Custom OpenAI model identifier"
                placeholder="e.g. gpt-4-turbo, gpt-3.5-turbo..."
                value={openAiCustomModelInput}
                onChange={(e) => {
                  setOpenAiCustomModelInput(e.target.value);
                  setOpenAiModelInput(e.target.value);
                }}
                className="settings-input-mono"
                style={{ marginTop: 8, width: '100%' }}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="settings-grid-auto">
          <div>
            <label className="form-label" htmlFor="gemini-key-input">Gemini API Key</label>
            <div className="dev-key-input-wrap">
              <input
                id="gemini-key-input"
                type={showAiKey ? 'text' : 'password'}
                placeholder={aiConfig.hasApiKey ? `Current: ${aiConfig.maskedKey} (Enter new to replace)` : 'AIzaSy...'}
                value={aiApiKeyInput}
                onChange={(e) => setAiApiKeyInput(e.target.value)}
                className="dev-key-input"
              />
              <button
                type="button"
                onClick={() => setShowAiKey(!showAiKey)}
                className="dev-key-eye"
                aria-label={showAiKey ? 'Hide Gemini API key' : 'Show Gemini API key'}
              >
                {showAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
              Get an API key from <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" style={{ color: '#0284C7', textDecoration: 'underline' }}>Google AI Studio</a>.
            </span>
          </div>

          <div>
            <label className="form-label" htmlFor="gemini-model-select">Gemini Model</label>
            <select
              id="gemini-model-select"
              value={isCustomModel ? 'custom' : aiModelInput}
              onChange={(e) => {
                if (e.target.value === 'custom') {
                  setIsCustomModel(true);
                  if (customModelInput.trim()) setAiModelInput(customModelInput.trim());
                } else {
                  setIsCustomModel(false);
                  setAiModelInput(e.target.value);
                }
              }}
              className="dev-select"
            >
              <option value="gemini-3.5-flash">gemini-3.5-flash (High speed, latest 3.5 generation)</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash (Next-generation fast model)</option>
              <option value="gemini-1.5-flash">gemini-1.5-flash (Fast, recommended)</option>
              <option value="gemini-1.5-pro">gemini-1.5-pro (High intelligence &amp; reasoning)</option>
              <option value="custom">⚙️ Custom Model (Enter your own model identifier)...</option>
            </select>
            {isCustomModel && (
              <input
                type="text"
                aria-label="Custom Gemini model identifier"
                placeholder="e.g. gemini-2.5-flash..."
                value={customModelInput}
                onChange={(e) => {
                  setCustomModelInput(e.target.value);
                  setAiModelInput(e.target.value);
                }}
                className="settings-input-mono"
                style={{ marginTop: 8, width: '100%' }}
              />
            )}
          </div>
        </div>
      )}

      <div className="settings-row" style={{ marginTop: 6 }}>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Active CRM Provider:{' '}
          <strong style={{ color: activeAiTab === 'openai' ? '#10A37F' : '#7C3AED' }}>
            {activeAiTab === 'openai' ? 'OpenAI ChatGPT' : 'Google Gemini'}
          </strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" onClick={onTestAiConnection} disabled={testingAi} className="settings-chip-btn" style={{ padding: '9px 16px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={14} className={testingAi ? 'spin' : ''} />
            <span>{testingAi ? 'Testing...' : `Test ${activeAiTab === 'openai' ? 'OpenAI' : 'Gemini'} Connection`}</span>
          </button>

          <button type="button" onClick={onSaveAiConfig} disabled={savingAi} className="settings-primary-btn">
            <Save size={14} />
            <span>{savingAi ? 'Saving...' : 'Save AI Configuration'}</span>
          </button>
        </div>
      </div>
    </div>

    <div className="dev-danger-zone">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Key size={18} />
        </div>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: '#991B1B', margin: 0 }}>
            Developer Database Reset &amp; Data Wipe Zone
          </h3>
          <p style={{ fontSize: 12, color: '#991B1B', margin: '2px 0 0' }}>
            Requires the private <code>DEV_KEY</code> configured in backend <code>.env</code>. Built-in example keys are rejected.
          </p>
        </div>
      </div>

      {wipeSuccess && <div className="settings-alert-success">{wipeSuccess}</div>}
      {wipeError && <div className="settings-alert-error">{wipeError}</div>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 520, flexWrap: 'wrap' }}>
        <input
          type={showDevKey ? 'text' : 'password'}
          aria-label="Developer wipe authorization key"
          placeholder="Enter DEV_KEY to authorize"
          value={devKeyInput}
          onChange={(e) => setDevKeyInput(e.target.value)}
          className="settings-input-mono"
          style={{ borderColor: '#FECDD3' }}
        />
        <button type="button" onClick={() => setShowDevKey(!showDevKey)} className="settings-danger-btn">
          {showDevKey ? 'Hide Key' : 'Show Key'}
        </button>
        <button
          type="button"
          onClick={onWipeDatabase}
          disabled={wipingData}
          className="settings-primary-btn"
          style={{ background: '#DC2626', boxShadow: '0 2px 6px rgba(220, 38, 38, 0.3)' }}
        >
          {wipingData ? 'Purging Data...' : 'Purge Database'}
        </button>
      </div>
    </div>
  </div>
);
