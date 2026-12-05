import { zeekLogs, ZeekLogType } from '../data/zeekLogs';
import { PivotKey } from './pivots';

export const DOC_BASE = 'https://docs.zeek.org/en/current/reference/logs/';
export const DOC_INDEX = `${DOC_BASE}index.html`;

const PAGES = [
  'conn.html', 'dns.html', 'http.html', 'files.html', 'ftp.html', 'ssl.html', 'x509.html',
  'smtp.html', 'ssh.html', 'pe.html', 'dhcp.html', 'ntp.html', 'smb.html', 'irc.html',
  'ldap.html', 'postgresql.html', 'quic.html', 'rdp.html', 'traceroute.html', 'tunnel.html',
  'known-and-software.html', 'weird-and-notice.html', 'analyzer.html', 'capture-loss-and-reporter.html',
];

const LOG_PAGE: Record<string, string> = {
  conn: 'conn.html',
  dns: 'dns.html',
  http: 'http.html',
  files: 'files.html',
  ftp: 'ftp.html',
  ssl: 'ssl.html',
  x509: 'x509.html',
  smtp: 'smtp.html',
  ssh: 'ssh.html',
  pe: 'pe.html',
  dhcp: 'dhcp.html',
  ntp: 'ntp.html',
  smb_files: 'smb.html',
  smb_mapping: 'smb.html',
  dce_rpc: 'smb.html',
  kerberos: 'smb.html',
  ntlm: 'smb.html',
  irc: 'irc.html',
  ldap: 'ldap.html',
  ldap_search: 'ldap.html',
  postgresql: 'postgresql.html',
  quic: 'quic.html',
  rdp: 'rdp.html',
  traceroute: 'traceroute.html',
  tunnel: 'tunnel.html',
  known_certs: 'known-and-software.html',
  known_hosts: 'known-and-software.html',
  known_services: 'known-and-software.html',
  software: 'known-and-software.html',
  weird: 'weird-and-notice.html',
  notice: 'weird-and-notice.html',
  dpd: 'analyzer.html',
  capture_loss: 'capture-loss-and-reporter.html',
  reporter: 'capture-loss-and-reporter.html',
};

const FUID_ARRAYS = new Set(['resp_fuids', 'orig_fuids', 'cert_chain_fuids', 'client_cert_chain_fuids']);
const UID_ARRAYS = new Set(['conn_uids']);
const IP_FIELDS = new Set(['id.orig_h', 'id.resp_h', 'src', 'dst']);
const HOST_FIELDS = new Set(['query', 'host', 'server_name']);
const HASH_FIELDS = new Set(['md5', 'sha1', 'sha256']);
const KNOWN_IDS = new Set(zeekLogs.map(log => log.id));
const CACHE_KEY = 'zeek-dictionary-wire-v1';

export interface LiveToken {
  key: Exclude<PivotKey, 'time'>;
  value: string;
  label: string;
}

export interface LiveField {
  name: string;
  value: string;
}

export interface LiveRecord {
  id: string;
  logId: string;
  ts: number | null;
  summary: string;
  tokens: LiveToken[];
  fields: LiveField[];
  sourceUrl: string;
}

export interface WireSnapshot {
  source: 'live' | 'cache' | 'excerpt';
  version: string | null;
  updated: string | null;
  fetchedAt: number;
  records: LiveRecord[];
  pagesOk: number;
  pagesTotal: number;
  error?: string;
}

export interface WireUpdate {
  done: number;
  total: number;
  pagesOk: number;
  records: LiveRecord[];
  version: string | null;
  updated: string | null;
}

export function docUrlFor(logId: string): string {
  return DOC_BASE + (LOG_PAGE[logId] ?? 'index.html');
}

export function extractJsonObjects(text: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const length = text.length;
  let index = 0;
  while (index < length) {
    if (text.charCodeAt(index) !== 123) {
      index += 1;
      continue;
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    let closed = -1;
    for (let cursor = index; cursor < length; cursor += 1) {
      const char = text[cursor];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          closed = cursor;
          break;
        }
      }
    }
    if (closed < 0) {
      index += 1;
      continue;
    }
    const slice = text.slice(index, closed + 1);
    index = closed + 1;
    try {
      const value = JSON.parse(slice) as unknown;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        out.push(value as Record<string, unknown>);
      }
    } catch {
      /* prose that only looked like JSON */
    }
  }
  return out;
}

export function classifyRecord(record: Record<string, unknown>, logs: ZeekLogType[] = zeekLogs): string | null {
  const keys = new Set(Object.keys(record));
  if (!keys.has('ts') && !keys.has('uid') && !keys.has('fuid') && !keys.has('id')) return null;
  if (keys.has('conn_state')) return 'conn';
  if (keys.has('method') && (keys.has('uri') || keys.has('status_code') || keys.has('host'))) return 'http';
  if (keys.has('qtype_name') || (keys.has('query') && (keys.has('qtype') || keys.has('rcode')))) return 'dns';
  if (keys.has('certificate.subject') || keys.has('certificate.serial')) return 'x509';
  if (keys.has('server_name') || (keys.has('cipher') && keys.has('established'))) return 'ssl';
  if (keys.has('note')) return 'notice';
  if (keys.has('name') && keys.has('notice')) return 'weird';
  if ((keys.has('fuid') || keys.has('md5') || keys.has('sha1')) && (keys.has('mime_type') || keys.has('analyzers') || keys.has('filename') || keys.has('extracted'))) return 'files';
  if (keys.has('mailfrom') || keys.has('helo')) return 'smtp';
  if (keys.has('auth_success') || keys.has('cipher_alg') || keys.has('kex_alg')) return 'ssh';
  if (keys.has('machine') || keys.has('compile_ts') || keys.has('is_64bit') || keys.has('is_exe')) return 'pe';
  if (keys.has('assigned_addr') || keys.has('msg_types') || (keys.has('mac') && keys.has('lease_time'))) return 'dhcp';
  if (!keys.has('ts')) return null;

  let best: { id: string; score: number } | null = null;
  let second = 0;
  for (const log of logs) {
    let score = 0;
    for (const field of log.fields) {
      if (keys.has(field.name)) score += 1;
    }
    if (!best || score > best.score) {
      second = best?.score ?? 0;
      best = { id: log.id, score };
    } else if (score > second) {
      second = score;
    }
  }
  if (best && best.score >= 5 && best.score > second) return best.id;
  return null;
}

function parseTs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed / 1000;
  }
  return null;
}

function asText(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) {
    return value.map(item => (item != null && typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ');
  }
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function endpoint(record: Record<string, unknown>): string {
  const orig = asText(record['id.orig_h']);
  const resp = asText(record['id.resp_h']);
  if (!orig || !resp) return '';
  return `${orig}:${asText(record['id.orig_p'])} → ${resp}:${asText(record['id.resp_p'])}`;
}

export function summarize(logId: string, record: Record<string, unknown>): string {
  const path = endpoint(record);
  switch (logId) {
    case 'conn':
      return [path, asText(record.proto), asText(record.service), asText(record.conn_state)].filter(Boolean).join('  ');
    case 'dns': {
      const answers = Array.isArray(record.answers) ? record.answers.slice(0, 2).map(String).join(', ') : '';
      return [asText(record.qtype_name) || 'DNS', asText(record.query), answers && `→ ${answers}`, asText(record.rcode_name)].filter(Boolean).join('  ');
    }
    case 'http': {
      const host = asText(record.host);
      const uri = asText(record.uri);
      const target = `${host}${uri}`.slice(0, 88);
      return [asText(record.method), target, asText(record.status_code)].filter(Boolean).join('  ');
    }
    case 'ssl':
      return [asText(record.version), asText(record.server_name) || path, asText(record.next_protocol)].filter(Boolean).join('  ');
    case 'files':
      return [asText(record.mime_type), asText(record.filename) || asText(record.extracted) || asText(record.source), asText(record.md5)].filter(Boolean).join('  ');
    case 'x509':
      return [asText(record['certificate.subject']), asText(record['certificate.issuer'])].filter(Boolean).join('  ·  ');
    case 'weird':
      return [asText(record.name), path].filter(Boolean).join('  ');
    case 'notice':
      return [asText(record.note), asText(record.msg)].filter(Boolean).join('  ·  ');
    case 'smtp':
      return [asText(record.mailfrom), Array.isArray(record.rcptto) ? `→ ${record.rcptto[0]}` : '', asText(record.subject)].filter(Boolean).join('  ');
    case 'ssh':
      return [asText(record.client), asText(record.server), asText(record.auth_success) && `auth ${asText(record.auth_success)}`].filter(Boolean).join('  ');
    default:
      return path || asText(record.uid) || asText(record.name) || logId;
  }
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function pushToken(tokens: LiveToken[], key: LiveToken['key'], value: unknown, label: string) {
  if (typeof value !== 'string' && typeof value !== 'number') return;
  const text = String(value).trim();
  if (!text || text.length > 180) return;
  if (tokens.some(token => token.key === key && token.value.toLowerCase() === text.toLowerCase())) return;
  tokens.push({ key, value: text, label });
}

function looksLikeIp(value: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value) || value.includes(':');
}

export function materialize(logId: string, record: Record<string, unknown>, sourceUrl: string): LiveRecord {
  const tokens: LiveToken[] = [];
  if (typeof record.uid === 'string') pushToken(tokens, 'uid', record.uid, 'uid');
  if (typeof record.fuid === 'string') pushToken(tokens, 'fuid', record.fuid, 'fuid');
  if ((logId === 'x509' || logId === 'pe') && typeof record.id === 'string') pushToken(tokens, 'fuid', record.id, 'id');

  for (const [name, value] of Object.entries(record)) {
    if (FUID_ARRAYS.has(name) && Array.isArray(value)) {
      value.forEach(item => pushToken(tokens, 'fuid', item, name));
    } else if (UID_ARRAYS.has(name) && Array.isArray(value)) {
      value.forEach(item => pushToken(tokens, 'uid', item, name));
    } else if (IP_FIELDS.has(name)) {
      pushToken(tokens, 'ip', value, name);
    } else if (HOST_FIELDS.has(name)) {
      pushToken(tokens, 'host', value, name);
    } else if (HASH_FIELDS.has(name)) {
      pushToken(tokens, 'hash', value, name);
    } else if (name === 'certificate.serial') {
      pushToken(tokens, 'cert', value, name);
    } else if (name === 'answers' && Array.isArray(value)) {
      value.forEach(item => {
        if (typeof item === 'string' && looksLikeIp(item)) pushToken(tokens, 'ip', item, 'answers');
      });
    }
  }

  const fields: LiveField[] = [];
  for (const [name, value] of Object.entries(record)) {
    if (value == null) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    const text = asText(value);
    if (!text) continue;
    fields.push({ name, value: text.length > 180 ? `${text.slice(0, 177)}…` : text });
  }

  const ts = parseTs(record.ts);
  const signature = [
    logId,
    asText(record.uid),
    asText(record.fuid),
    asText(record.id),
    asText(record.ts),
    asText(record.query),
    asText(record.qtype_name),
    asText(record.trans_id),
    asText(record.uri),
    asText(record.note),
    asText(record.name),
    asText(record.conn_state),
    asText(record['certificate.serial']),
    asText(record.cipher),
  ].join('|');

  return {
    id: hashString(signature),
    logId,
    ts,
    summary: summarize(logId, record),
    tokens,
    fields,
    sourceUrl,
  };
}

function recordsFromHtml(html: string, sourceUrl: string): { records: LiveRecord[]; version: string | null; updated: string | null } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = doc.querySelector('title')?.textContent ?? '';
  const version = title.match(/Book of Zeek \(([^)]+)\)/)?.[1] ?? null;
  const updatedText = doc.querySelector('.lastupdated')?.textContent ?? '';
  const updated = updatedText.match(/Last updated on\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})/)?.[1] ?? null;
  const blocks = [...doc.querySelectorAll('pre')].map(node => node.textContent ?? '').join('\n');
  const records: LiveRecord[] = [];
  for (const object of extractJsonObjects(blocks)) {
    const logId = classifyRecord(object);
    if (!logId || !KNOWN_IDS.has(logId)) continue;
    records.push(materialize(logId, object, sourceUrl));
  }
  return { records, version, updated };
}

function prune(records: LiveRecord[]): LiveRecord[] {
  const owners = new Map<string, Set<string>>();
  for (const record of records) {
    for (const token of record.tokens) {
      if (token.key === 'ip' || token.key === 'host') continue;
      const key = `${token.key}:${token.value.toLowerCase()}`;
      const set = owners.get(key) ?? new Set<string>();
      set.add(record.logId);
      owners.set(key, set);
    }
  }
  const linked = (record: LiveRecord) => record.tokens.some(token => {
    if (token.key === 'ip' || token.key === 'host') return false;
    const set = owners.get(`${token.key}:${token.value.toLowerCase()}`);
    return !!set && set.size > 1;
  });

  const groups = new Map<string, LiveRecord[]>();
  for (const record of records) {
    const group = groups.get(record.logId) ?? [];
    group.push(record);
    groups.set(record.logId, group);
  }

  const kept: LiveRecord[] = [];
  for (const group of groups.values()) {
    const ranked = group.slice().sort((a, b) => Number(linked(b)) - Number(linked(a)) || (b.ts ?? 0) - (a.ts ?? 0));
    const chosen = ranked.filter(linked).slice(0, 20);
    for (const record of ranked) {
      if (chosen.length >= 8) break;
      if (!chosen.includes(record)) chosen.push(record);
    }
    kept.push(...chosen);
  }
  kept.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  return kept;
}

async function pool<T>(items: T[], size: number, task: (item: T) => Promise<void>) {
  const queue = items.slice();
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) {
      const item = queue.shift();
      if (!item) return;
      await task(item);
    }
  }));
}

export async function pullZeekWire(options: {
  signal: AbortSignal;
  onUpdate: (update: WireUpdate) => void;
}): Promise<Pick<WireSnapshot, 'records' | 'version' | 'updated' | 'pagesOk' | 'pagesTotal'>> {
  const collected = new Map<string, LiveRecord>();
  let version: string | null = null;
  let updated: string | null = null;
  let done = 0;
  let pagesOk = 0;
  const total = PAGES.length;

  await pool(PAGES, 6, async page => {
    if (options.signal.aborted) return;
    const sourceUrl = DOC_BASE + page;
    try {
      const response = await fetch(sourceUrl, { signal: options.signal, cache: 'no-cache' });
      if (response.ok) {
        const html = await response.text();
        const parsed = recordsFromHtml(html, sourceUrl);
        if (parsed.version) version = parsed.version;
        if (parsed.updated) updated = parsed.updated;
        for (const record of parsed.records) collected.set(record.id, record);
        pagesOk += 1;
      }
    } catch {
      /* one page failing should not drop the rest of the book */
    } finally {
      done += 1;
      if (!options.signal.aborted) {
        options.onUpdate({
          done,
          total,
          pagesOk,
          records: [...collected.values()].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)),
          version,
          updated,
        });
      }
    }
  });

  return {
    records: prune([...collected.values()]),
    version,
    updated,
    pagesOk,
    pagesTotal: total,
  };
}

export function expandChain(records: LiveRecord[], key: LiveToken['key'], value: string): LiveRecord[] {
  const needle = value.toLowerCase();
  const matches = (record: LiveRecord, tokenKey: LiveToken['key'], tokenValue: string) =>
    record.tokens.some(token => token.key === tokenKey && token.value.toLowerCase() === tokenValue.toLowerCase());

  const direct = records.filter(record => matches(record, key, needle));
  const seen = new Set(direct.map(record => record.id));
  const bridges: { key: LiveToken['key']; value: string }[] = [];
  for (const record of direct) {
    for (const token of record.tokens) {
      if (token.key === 'ip' || token.key === 'host') continue;
      if (token.key === key && token.value.toLowerCase() === needle) continue;
      bridges.push({ key: token.key, value: token.value });
    }
  }
  const hop = records.filter(record => !seen.has(record.id) && bridges.some(bridge => matches(record, bridge.key, bridge.value)));
  return [...direct, ...hop].slice(0, 48).sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
}

const EXCERPT: { logId: string; source: string; record: Record<string, unknown> }[] = [
  {
    logId: 'conn',
    source: 'conn.html',
    record: {"ts":1591367999.430166,"uid":"C5bLoe2Mvxqhawzqqd","id.orig_h":"192.168.4.76","id.orig_p":46378,"id.resp_h":"31.3.245.133","id.resp_p":80,"proto":"tcp","service":"http","duration":0.25411510467529297,"orig_bytes":77,"resp_bytes":295,"conn_state":"SF","missed_bytes":0,"history":"ShADadFf","orig_pkts":6,"orig_ip_bytes":397,"resp_pkts":4,"resp_ip_bytes":511,"ip_proto":6},
  },
  {
    logId: 'http',
    source: 'http.html',
    record: {"ts":1591367999.512593,"uid":"C5bLoe2Mvxqhawzqqd","id.orig_h":"192.168.4.76","id.orig_p":46378,"id.resp_h":"31.3.245.133","id.resp_p":80,"trans_depth":1,"method":"GET","host":"testmyids.com","uri":"/","version":"1.1","user_agent":"curl/7.47.0","request_body_len":0,"response_body_len":39,"status_code":200,"status_msg":"OK","tags":[],"resp_fuids":["FEEsZS1w0Z0VJIb5x4"],"resp_mime_types":["text/plain"]},
  },
  {
    logId: 'conn',
    source: 'files.html',
    record: {"ts":1596820191.94147,"uid":"CzoFRWTQ6YIzfFXHk","id.orig_h":"192.168.4.37","id.orig_p":58264,"id.resp_h":"23.195.64.241","id.resp_p":80,"proto":"tcp","service":"http","duration":0.050640106201171875,"orig_bytes":211,"resp_bytes":179604,"conn_state":"SF","missed_bytes":0,"history":"ShADadtFf","orig_pkts":93,"orig_ip_bytes":5091,"resp_pkts":129,"resp_ip_bytes":186320},
  },
  {
    logId: 'http',
    source: 'files.html',
    record: {"ts":1596820191.94812,"uid":"CzoFRWTQ6YIzfFXHk","id.orig_h":"192.168.4.37","id.orig_p":58264,"id.resp_h":"23.195.64.241","id.resp_p":80,"trans_depth":1,"method":"GET","host":"download.microsoft.com","uri":"/download/d/e/5/de5351d6-4463-4cc3-a27c-3e2274263c43/wfetch.exe","version":"1.1","user_agent":"Wget/1.19.4 (linux-gnu)","request_body_len":0,"response_body_len":179272,"status_code":200,"status_msg":"OK","tags":[],"resp_fuids":["FBbQxG1GXLXgmWhbk9"],"resp_mime_types":["application/x-dosexec"]},
  },
  {
    logId: 'files',
    source: 'files.html',
    record: {"ts":1596820191.969902,"fuid":"FBbQxG1GXLXgmWhbk9","uid":"CzoFRWTQ6YIzfFXHk","id.orig_h":"192.168.4.37","id.orig_p":58264,"id.resp_h":"23.195.64.241","id.resp_p":80,"source":"HTTP","depth":0,"analyzers":["EXTRACT","PE"],"mime_type":"application/x-dosexec","duration":0.015498876571655273,"is_orig":false,"seen_bytes":179272,"total_bytes":179272,"missing_bytes":0,"overflow_bytes":0,"timedout":false,"extracted":"HTTP-FBbQxG1GXLXgmWhbk9.exe","extracted_cutoff":false},
  },
  {
    logId: 'conn',
    source: 'ssl.html',
    record: {"ts":1598377391.716515,"uid":"CsukF91Bx9mrqdEaH9","id.orig_h":"192.168.4.49","id.orig_p":56718,"id.resp_h":"13.32.202.10","id.resp_p":443,"proto":"tcp","service":"ssl","duration":0.497269868850708,"orig_bytes":929,"resp_bytes":31113,"conn_state":"SF","missed_bytes":0,"history":"ShADadfF","orig_pkts":37,"orig_ip_bytes":2861,"resp_pkts":34,"resp_ip_bytes":32889},
  },
  {
    logId: 'ssl',
    source: 'ssl.html',
    record: {"ts":1598377391.921726,"uid":"CsukF91Bx9mrqdEaH9","id.orig_h":"192.168.4.49","id.orig_p":56718,"id.resp_h":"13.32.202.10","id.resp_p":443,"version":"TLSv12","cipher":"TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256","curve":"secp256r1","server_name":"www.taosecurity.com","resumed":false,"next_protocol":"h2","established":true,"cert_chain_fuids":["F2XEvj1CahhdhtfvT4","FZ7ygD3ERPfEVVohG9","F7vklpOKI4yX9wmvh","FAnbnR32nIIr2j9XV"],"client_cert_chain_fuids":[],"subject":"CN=www.taosecurity.com","issuer":"CN=Amazon,OU=Server CA 1B,O=Amazon,C=US"},
  },
  {
    logId: 'x509',
    source: 'x509.html',
    record: {"ts":1598377391.938343,"id":"F2XEvj1CahhdhtfvT4","certificate.version":3,"certificate.serial":"0B58BC3898391F36592BA1BE1F6B03EF","certificate.subject":"CN=www.taosecurity.com","certificate.issuer":"CN=Amazon,OU=Server CA 1B,O=Amazon,C=US","certificate.not_valid_before":1590969600,"certificate.not_valid_after":1625140800,"certificate.key_alg":"rsaEncryption","certificate.sig_alg":"sha256WithRSAEncryption","certificate.key_type":"rsa","certificate.key_length":2048,"certificate.exponent":"65537","san.dns":["www.taosecurity.com","taosecurity.com"],"basic_constraints.ca":false},
  },
  {
    logId: 'dns',
    source: 'dns.html',
    record: {"ts":1774911641.803041,"uid":"CHhAvVGS1DHFjwGM9","id.orig_h":"172.17.0.2","id.orig_p":36844,"id.resp_h":"1.1.1.1","id.resp_p":53,"proto":"udp","trans_id":20661,"rtt":0.03837108612060547,"query":"zeek.org","qclass":1,"qclass_name":"C_INTERNET","qtype":1,"qtype_name":"A","rcode":0,"rcode_name":"NOERROR","AA":false,"TC":false,"RD":true,"RA":true,"Z":2,"answers":["192.0.78.150","192.0.78.212"],"TTLs":[60,60],"rejected":false},
  },
  {
    logId: 'weird',
    source: 'weird-and-notice.html',
    record: {"ts":"2021-01-04T04:59:21.582639Z","uid":"CxdbSa2KGTlMl3PPB2","id.orig_h":"192.168.4.129","id.orig_p":51020,"id.resp_h":"40.71.25.43","id.resp_p":8080,"name":"bad_HTTP_request","notice":false,"peer":"so16-enp0s8-1"},
  },
  {
    logId: 'notice',
    source: 'weird-and-notice.html',
    record: {"ts":"2021-01-04T04:59:23.038713Z","uid":"CxdbSa2KGTlMl3PPB2","id.orig_h":"192.168.4.129","id.orig_p":51020,"id.resp_h":"40.71.25.43","id.resp_p":8080,"fuid":"FtEE2txjFBxLDbffi","proto":"tcp","note":"SSL::Invalid_Server_Cert","msg":"SSL certificate validation failed with (unable to get local issuer certificate)","src":"192.168.4.129","dst":"40.71.25.43","p":8080,"actions":["Notice::ACTION_LOG"],"suppress_for":3600},
  },
];

export function excerptWire(): WireSnapshot {
  return {
    source: 'excerpt',
    version: null,
    updated: 'December 02, 2026',
    fetchedAt: Date.now(),
    records: EXCERPT.map(item => materialize(item.logId, item.record, DOC_BASE + item.source)),
    pagesOk: 0,
    pagesTotal: PAGES.length,
    error: 'docs.zeek.org did not respond. Showing a saved excerpt from the Book of Zeek.',
  };
}

export function readWireCache(): WireSnapshot | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WireSnapshot;
    if (!parsed || !Array.isArray(parsed.records) || parsed.records.length === 0) return null;
    return { ...parsed, source: 'cache' };
  } catch {
    return null;
  }
}

export function writeWireCache(snapshot: WireSnapshot) {
  try {
    const copy: WireSnapshot = { ...snapshot, source: 'live' };
    delete copy.error;
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(copy));
  } catch {
    /* quota */
  }
}

export function formatZeekTime(ts: number | null): { utc: string; ct: string } {
  if (ts == null || !Number.isFinite(ts)) return { utc: '—', ct: '' };
  const date = new Date(ts * 1000);
  if (Number.isNaN(date.getTime())) return { utc: '—', ct: '' };
  const utc = `${date.toLocaleString('en-GB', {
    timeZone: 'UTC',
    hour12: false,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })} UTC`;
  const ct = date.toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    hour12: true,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return { utc, ct };
}

export function formatPulledAt(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}
