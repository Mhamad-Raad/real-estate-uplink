const IPV4_TAIL = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6_GROUPS = 8;

const hex = (high: number, low: number) => ((high << 8) | low).toString(16);

/** Eight groups of an IPv6 address, written short (`0`, `db8`), with an IPv4 tail turned to hex. */
const groupsOf = (address: string) => {
  const tail = IPV4_TAIL.exec(address);
  const text =
    tail === null
      ? address
      : `${address.slice(0, tail.index)}${hex(Number(tail[1]), Number(tail[2]))}:${hex(Number(tail[3]), Number(tail[4]))}`;
  const [head = '', rest] = text.split('::');
  const left = head === '' ? [] : head.split(':');
  const right = rest === undefined || rest === '' ? [] : rest.split(':');
  const zeros =
    rest === undefined ? [] : Array<string>(IPV6_GROUPS - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].map((group) => parseInt(group, 16).toString(16));
};

/**
 * The subject a client address is limited under. IPv4 stays as it is. One IPv6 client usually
 * holds a whole /64 and can pick any address in it, so IPv6 is limited per /64; an IPv4 address
 * written as IPv6 (`::ffff:192.0.2.1`) counts as that IPv4 address. Expects a valid address.
 */
export const addressSubject = (ip: string): string => {
  const address = (ip.split('%', 1)[0] ?? ip).toLowerCase();
  if (!address.includes(':')) return address;
  const groups = groupsOf(address);
  const mapped = groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff';
  if (mapped) {
    const [high = 0, low = 0] = groups.slice(6).map((group) => parseInt(group, 16));
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
};
