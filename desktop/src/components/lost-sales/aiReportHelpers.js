export function resolveActiveAiProviderName(aiConfig, status) {
  if (aiConfig?.hasOpenAiKey) {
    return `OpenAI (${aiConfig.openaiModel || 'GPT-4o'})`;
  }
  if (aiConfig?.hasApiKey) {
    return `Gemini (${aiConfig.model || 'Gemini 1.5'})`;
  }
  if (status?.activeProvider === 'openai') {
    return 'OpenAI ChatGPT';
  }
  if (status?.activeProvider === 'gemini') {
    return 'Google Gemini';
  }
  return null;
}

export function buildExternalAiPromptNotice(period, reportType, provider) {
  return {
    period,
    type: reportType,
    provider,
    message: `${provider} prompt with showroom data copied to clipboard! Paste (Ctrl+V) in the opened ${provider} tab.`,
  };
}
