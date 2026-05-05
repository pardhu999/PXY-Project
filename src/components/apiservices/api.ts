const BASE_URL = 'https://pyx-masterdata-serivce-gedha7bja3awbbey.canadacentral-01.azurewebsites.net/api/agents';
const KEYS_BASE_URL = 'http://192.168.100.96/api/keys';

const handleResponse = async (res: Response) => {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Request failed: ${res.status} ${res.statusText}${text ? ` - ${text}` : ''}`);
  }
  if (res.status === 204) return true;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await res.json();
    } catch {
      return {};
    }
  }
  // Fallback to text for plain responses
  try {
    const text = await res.text();
    return text;
  } catch {
    return '';
  }
};

const mapArray = (arr?: any[]) => arr?.map((item: any) => item.value) ?? [];
const wrapArray = (arr?: string[]) => arr?.map((item: string) => ({ value: item })) ?? [];

const transformAgentResponse = (agent: any) => ({
  ...agent,
  tags: mapArray(agent.tags),
  features: mapArray(agent.features),
  integrations: mapArray(agent.integrations),
  isActive: agent.active,
  isNew: agent.new,
  isPremium: agent.premium,
});

export async function fetchAgentsPaginated({ page = 0, size = 20, sort = [] }: {
  page?: number;
  size?: number;
  sort?: string[];
} = {}) {
  const params = new URLSearchParams({
    page: page.toString(),
    size: size.toString(),
  });
  sort.forEach(s => params.append('sort', s));

  const res = await fetch(`${BASE_URL}?${params.toString()}`);
  return handleResponse(res);
}

export async function createAgent(agent: any) {
  const payload = {
    ...agent,
    tags: wrapArray(agent.tags),
    features: wrapArray(agent.features),
    integrations: wrapArray(agent.integrations),
  };
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function fetchAgentById(id: string) {
  const res = await fetch(`${BASE_URL}/${id}`);
  const agent = await handleResponse(res);
  return transformAgentResponse(agent);
}

export async function deleteAgentById(id: string) {
  const res = await fetch(`${BASE_URL}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete agent');
  return true;
}

export async function updateAgentById(id: string, agent: any) {
  const payload = {
    ...agent,
    tags: wrapArray(agent.tags),
    features: wrapArray(agent.features),
    integrations: wrapArray(agent.integrations),
  };

  const res = await fetch(`${BASE_URL}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const updated = await handleResponse(res);
  return transformAgentResponse(updated);
}

export async function fetchAgentDetailById(id: string) {
  const res = await fetch(`${BASE_URL}/${id}/detail`);
  const detail = await handleResponse(res);

  return {
    ...transformAgentResponse(detail),
    howitWorks: detail.howItWorks?.map((step: any) => ({
      id: step.stepNumber,
      title: step.title,
      description: step.description,
    })) ?? [],
    features: detail.features ? detail.features.map((f: any) => f.value || f) : [],
    reviewsList: detail.reviewsList ?? [],
  };
}

export async function fetchAgentCards() {
  const res = await fetch(`${BASE_URL}/cards`);
  const cards = await handleResponse(res);
  return cards.map(transformAgentResponse);
}

export async function createApiKey(userId: string, payload: { name: string; permissions: string[] }) {
  const params = new URLSearchParams({ userId });
  const queryUrl = `${KEYS_BASE_URL}?${params.toString()}`;

  // First attempt: userId as query param
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(queryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal,
      mode: 'cors',
      referrerPolicy: 'no-referrer',
    });
    return await handleResponse(res);
  } catch (firstErr: any) {
    // If server rejects or network fails, try second format: userId inside body
    try {
      const res = await fetch(KEYS_BASE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, ...payload }),
        cache: 'no-store',
        mode: 'cors',
        referrerPolicy: 'no-referrer',
      });
      return await handleResponse(res);
    } catch (secondErr: any) {
      const firstMsg = firstErr?.message ? `First attempt failed: ${firstErr.message}` : '';
      const secondMsg = secondErr?.message ? `Second attempt failed: ${secondErr.message}` : '';
      throw new Error([firstMsg, secondMsg].filter(Boolean).join(' | '));
    }
  } finally {
    clearTimeout(timeout);
  }
}
