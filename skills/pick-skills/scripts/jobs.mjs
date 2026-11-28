const jobPatterns = {
  clarify: /brainstorm|clarif|interview|grill|requirement|\bprd\b/,
  plan: /\bplan(s|ning)?\b|roadmap|task breakdown/,
  implement: /\btdd\b|test-driven|implementation/,
  debug: /debug|root cause|diagnos/,
  review: /review/,
  verify: /verif/,
  'coding-style': /karpathy|coding style|coding guidelines|clean code/,
  'domain-model': /domain model|\bddd\b/,
  architecture: /architect/,
  security: /secur|harden|owasp/,
  'security-audit': /audit|pentest|vulnerab/,
  performance: /performance|optimi[sz]/,
  'ui-design': /\bui\b|\bux\b|design system|frontend design/,
  'ui-art-direction': /taste|art direction|aesthetic/,
  'ui-polish': /polish|animation|motion/,
  'browser-tests': /playwright|puppeteer|\be2e\b|browser test/,
  documents: /\bdocx\b|\bpdf\b|\bxlsx\b|\bpptx\b/,
  diagrams: /diagram|mermaid|excalidraw/,
  'codebase-map': /codebase|knowledge graph/,
  cost: /\btokens?\b|\bcost\b/,
};

export const JOBS = Object.keys(jobPatterns);
export const STACKS = [
  'nextjs', 'react', 'vue', 'svelte', 'angular', 'supabase', 'postgres', 'mongodb',
  'redis', 'firebase', 'stripe', 'expo', 'react-native', 'flutter', 'swift',
  'cloudflare', 'vercel', 'netlify', 'aws', 'azure', 'gcp', 'terraform', 'django',
  'fastapi', 'rails', 'laravel', 'wordpress', 'shopify', 'dotnet',
];

const stackAliases = {
  nextjs: /next\.?js/,
  react: /\breact\b(?![- ]native)/,
  'react-native': /react.native/,
  dotnet: /\.net\b|dotnet/,
  gcp: /\bgcp\b|google cloud/,
  postgres: /postgres/,
};
const stackPatterns = STACKS.map((term) => [term, stackAliases[term] ?? new RegExp(`\\b${term}\\b`)]);

export function jobsInText(text) {
  const normalized = text.toLowerCase();
  return JOBS.filter((job) => jobPatterns[job].test(normalized));
}

export function stackJobsInText(text) {
  const normalized = text.toLowerCase();
  return stackPatterns.filter(([, pattern]) => pattern.test(normalized)).map(([term]) => `stack:${term}`);
}
