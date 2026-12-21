import { FLAGSHIP_MODELS, LAST_CHECKED } from './flagshipModels.js';

/**
 * FRONTIER — Semantic capability profiles for Qdrant vector indexing & Oracle RAG.
 * Model names are hydrated directly from flagshipModels.js so daily updates stay in sync.
 */
const BASE_PROFILES = [
  {
    id: 1,
    lab: 'OpenAI',
    region: 'Global',
    stage: 1,
    url: 'https://openai.com',
    license: 'Proprietary API',
    strengths: ['coding', 'native audio & video', 'persistent long-horizon agents', 'engineering', 'visual design'],
    summary:
      'Flagship general intelligence model excelling at end-to-end software and hardware engineering, native motion/audio perception, visual design, and multi-hour persistent autonomous workflows.',
  },
  {
    id: 2,
    lab: 'Anthropic',
    region: 'Global',
    stage: 1,
    url: 'https://anthropic.com',
    license: 'Proprietary API',
    strengths: ['deep reasoning', 'software engineering', 'finance', 'scientific research', 'long-horizon agents'],
    summary:
      'Frontier reasoning and agentic coding flagship engineered for demanding technical work, complex multi-step research, financial analysis, and disciplined long-context execution.',
  },
  {
    id: 3,
    lab: 'DeepMind',
    region: 'Global',
    stage: 1,
    url: 'https://deepmind.google',
    license: 'Proprietary API',
    strengths: ['natively multimodal', 'long-horizon projects', 'scientific reasoning', 'enterprise analysis', 'deep synthesis'],
    summary:
      'Google DeepMind frontier multimodal reasoning flagship designed for the hardest long-horizon engineering, multimodal document synthesis, science, and complex enterprise workflows.',
  },
  {
    id: 4,
    lab: 'xAI',
    region: 'Global',
    stage: 1,
    url: 'https://grok.com',
    license: 'Proprietary API',
    strengths: ['coding', 'agentic tool calling', 'configurable reasoning', 'real-time knowledge', 'low hallucination'],
    summary:
      'Flagship reasoning and coding model featuring configurable reasoning depth, reliable agentic tool calling, minimal hallucinations, and real-time knowledge integration.',
  },
  {
    id: 5,
    lab: 'Mistral',
    region: 'Global',
    stage: 1,
    url: 'https://mistral.ai',
    license: 'Open-Weight (Mistral Ecosystem 5)',
    strengths: ['open-weight', 'high efficiency', 'frontend & 3D WebGL', 'agentic coding', 'sovereign self-hosting'],
    summary:
      'Ultra-efficient 422B MoE (24B active) open-weight flagship with 1M context, delivering frontier agentic coding, 3D/frontend generation, and strong sovereign self-hosting economics.',
  },
  {
    id: 6,
    lab: 'DeepSeek',
    region: 'China',
    stage: 2,
    url: 'https://www.deepseek.com',
    license: 'Open-Weight (MIT)',
    strengths: ['open-weight', 'extreme cost efficiency', 'native vision', 'computer use & agents', 'coding'],
    summary:
      'High-speed MIT open-weight flagship with native visual understanding, strong agentic computer use, and industry-leading intelligence per dollar for coding and long-horizon tasks.',
  },
  {
    id: 7,
    lab: 'Qwen',
    region: 'China',
    stage: 2,
    url: 'https://chat.qwen.ai',
    license: 'Proprietary API (Qwen4 family)',
    strengths: ['2.4T backbone', 'native vision', '1M context', 'multilingual Chinese & English', 'tool proficiency'],
    summary:
      'Alibaba flagship built on a 2.4T-parameter Qwen4 backbone with native vision and 1M-token context, strong in bilingual Chinese/English work, professional tools, and long-horizon execution.',
  },
  {
    id: 8,
    lab: 'Kimi',
    region: 'China',
    stage: 2,
    url: 'https://kimi.moonshot.cn',
    license: 'Open-Weight (3T-class)',
    strengths: ['3T-class open-weight', '3D & game engines', 'financial research', '1M context', 'long-horizon agents'],
    summary:
      'Moonshot AI 3T-class open-weight flagship with native vision and 1M context, standing out in complex end-to-end coding, Three.js/3D creation, Godot/Unreal workflows, and deep financial research.',
  },
  {
    id: 9,
    lab: 'Zhipu',
    region: 'China',
    stage: 2,
    url: 'https://chatglm.cn',
    license: 'Proprietary & Open Ecosystem',
    strengths: ['Loop Transformer', 'generalized coding', '3D & shader generation', 'video-via-code', 'agentic engineering'],
    summary:
      'Z.ai flagship built on a Loop Transformer architecture pushing Generalized Coding—spanning software engineering, interactive 3D/GLSL scenes, game builds, and full-project vision reasoning.',
  },
  {
    id: 10,
    lab: 'MiniMax',
    region: 'China',
    stage: 2,
    url: 'https://www.minimaxi.com',
    license: 'Open-Weight (2.74T)',
    strengths: ['2.74T open-weight', 'native multimodal', 'code-to-3D & game dev', '1M context', 'long-horizon coding'],
    summary:
      '2.74T natively multimodal open-weight flagship (66B active, 1M context) specializing in long-horizon coding, Blender/WebGL/Unreal Engine 3D pipelines, and code-driven multimedia creation.',
  },
];

export const MODEL_PROFILES = BASE_PROFILES.map((item) => ({
  ...item,
  model: FLAGSHIP_MODELS[item.lab] || item.lab,
  lastChecked: LAST_CHECKED,
}));

export function buildProfileDocument(profile) {
  return [
    `Lab: ${profile.lab} (${profile.region})`,
    `Flagship Model: ${profile.model}`,
    `License: ${profile.license}`,
    `Strengths: ${profile.strengths.join(', ')}`,
    `Summary: ${profile.summary}`,
    `Verified: ${profile.lastChecked}`,
  ].join('\n');
}

export { FLAGSHIP_MODELS, LAST_CHECKED };
export default MODEL_PROFILES;
