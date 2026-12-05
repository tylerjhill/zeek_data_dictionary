import { ZeekLogType } from '../data/zeekLogs';

export type PivotKey = 'uid' | 'fuid' | 'ip' | 'host' | 'hash' | 'cert' | 'time';

export type ArmedPivot =
  | { kind: 'field'; field: string; family: PivotKey; label: string }
  | { kind: 'value'; key: Exclude<PivotKey, 'time'>; value: string; label: string };

const FIELD_FAMILY: Record<string, PivotKey> = {
  uid: 'uid',
  conn_uids: 'uid',
  fuid: 'fuid',
  parent_fuid: 'fuid',
  resp_fuids: 'fuid',
  orig_fuids: 'fuid',
  cert_chain_fuids: 'fuid',
  client_cert_chain_fuids: 'fuid',
  'id.orig_h': 'ip',
  'id.resp_h': 'ip',
  'id.orig_p': 'ip',
  'id.resp_p': 'ip',
  src: 'ip',
  dst: 'ip',
  md5: 'hash',
  sha1: 'hash',
  sha256: 'hash',
  query: 'host',
  host: 'host',
  server_name: 'host',
  'certificate.serial': 'cert',
  ts: 'time',
};

const FAMILY_META: Record<PivotKey, { label: string; detail: string; cut: string[] }> = {
  uid: {
    label: 'Connection UID',
    detail: 'The same uid is stamped on every log Zeek writes for one connection. This is the cleanest join in the system.',
    cut: ['uid', 'id.orig_h', 'id.resp_h', 'id.resp_p', 'service'],
  },
  fuid: {
    label: 'File UID',
    detail: 'Follow a file from the protocol that carried it into files.log, hashes, PE headers, and certificate chains.',
    cut: ['fuid', 'uid', 'mime_type', 'filename', 'md5', 'sha256'],
  },
  ip: {
    label: 'Endpoints',
    detail: 'Source and destination addresses tie a host’s activity together when a uid is not shared.',
    cut: ['id.orig_h', 'id.resp_h', 'id.resp_p', 'proto', 'service'],
  },
  host: {
    label: 'Hostname',
    detail: 'DNS query, HTTP Host, and TLS SNI are the same name seen at three layers.',
    cut: ['query', 'host', 'server_name', 'uid'],
  },
  hash: {
    label: 'File hash',
    detail: 'MD5, SHA1, and SHA256 identify the same bytes wherever they were transferred.',
    cut: ['md5', 'sha1', 'sha256', 'filename', 'mime_type'],
  },
  cert: {
    label: 'Certificate',
    detail: 'A certificate serial joins the handshake to the x509 record and any known-cert inventory.',
    cut: ['certificate.serial', 'certificate.subject', 'server_name'],
  },
  time: {
    label: 'Timestamp',
    detail: 'Time is a weak pivot. Use it as a window around a uid or a host, not as the join key.',
    cut: ['ts', 'uid'],
  },
};

const PRIMARY: Record<PivotKey, string[]> = {
  uid: ['uid', 'conn_uids'],
  fuid: ['fuid', 'resp_fuids', 'orig_fuids', 'cert_chain_fuids', 'client_cert_chain_fuids', 'parent_fuid', 'id'],
  ip: ['id.orig_h', 'id.resp_h', 'src', 'dst'],
  host: ['query', 'host', 'server_name'],
  hash: ['md5', 'sha1', 'sha256'],
  cert: ['certificate.serial'],
  time: ['ts'],
};

export const CORE_LOG_IDS = [
  'conn', 'dns', 'http', 'ssl', 'x509', 'files', 'smtp', 'ssh', 'ftp', 'dhcp', 'weird', 'notice',
];

export const INVESTIGATION_ORDER = [
  'conn', 'dns', 'http', 'ssl', 'quic', 'ssh', 'smtp', 'ftp', 'irc', 'rdp', 'ldap', 'ldap_search',
  'postgresql', 'dhcp', 'ntp', 'smb_mapping', 'smb_files', 'dce_rpc', 'kerberos', 'ntlm',
  'files', 'pe', 'x509', 'known_certs', 'known_hosts', 'known_services', 'software',
  'weird', 'notice', 'tunnel', 'traceroute', 'dpd', 'capture_loss', 'reporter',
];

export function fieldFamily(log: ZeekLogType, fieldName: string): PivotKey | null {
  if (fieldName === 'id' && (log.id === 'x509' || log.id === 'pe')) return 'fuid';
  return FIELD_FAMILY[fieldName] ?? null;
}

export function familyMeta(family: PivotKey) {
  return FAMILY_META[family];
}

export interface SchemaPivot {
  family: PivotKey;
  field: string;
  label: string;
  detail: string;
  targets: ZeekLogType[];
}

export function schemaPivots(log: ZeekLogType, all: ZeekLogType[]): SchemaPivot[] {
  const present = new Set<PivotKey>();
  for (const field of log.fields) {
    const family = fieldFamily(log, field.name);
    if (family) present.add(family);
  }

  const pivots: SchemaPivot[] = [];
  for (const family of present) {
    const field = PRIMARY[family].find(name =>
      log.fields.some(f => f.name === name) || (name === 'id' && (log.id === 'x509' || log.id === 'pe'))
    ) ?? PRIMARY[family][0];
    const targets = all.filter(other => other.id !== log.id && other.fields.some(f => fieldFamily(other, f.name) === family));
    pivots.push({
      family,
      field,
      label: FAMILY_META[family].label,
      detail: FAMILY_META[family].detail,
      targets,
    });
  }

  const rank: Record<PivotKey, number> = { uid: 0, fuid: 1, host: 2, hash: 3, cert: 4, ip: 5, time: 6 };
  pivots.sort((a, b) => rank[a.family] - rank[b.family] || b.targets.length - a.targets.length);
  return pivots;
}

export function logsInFamily(logs: ZeekLogType[], family: PivotKey): string[] {
  return logs.filter(log => log.fields.some(field => fieldFamily(log, field.name) === family)).map(log => log.id);
}

export function orderLogIds(ids: Iterable<string>): string[] {
  return [...ids].sort((a, b) => {
    const ia = INVESTIGATION_ORDER.indexOf(a);
    const ib = INVESTIGATION_ORDER.indexOf(b);
    return (ia < 0 ? 100 : ia) - (ib < 0 ? 100 : ib) || a.localeCompare(b);
  });
}

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function pivotQuery(logs: ZeekLogType[], family: PivotKey, logIds: string[], value?: string): string {
  const wanted = FAMILY_META[family].cut;
  const header = value
    ? `# ${FAMILY_META[family].label} = ${value}`
    : `# ${FAMILY_META[family].label}`;
  const lines = logIds.slice(0, 6).map(id => {
    const log = logs.find(item => item.id === id);
    const have = log ? wanted.filter(name => log.fields.some(field => field.name === name)) : wanted;
    const cols = (have.length ? have : ['ts']).join(' ');
    const cut = `zeek-cut ${cols} < ${id}.log`;
    return value ? `${cut} | grep -F ${shQuote(value)}` : cut;
  });
  return [header, ...lines].join('\n');
}
