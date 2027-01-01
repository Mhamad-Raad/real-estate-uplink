import { BlockList } from 'node:net';
import { networkInterfaces } from 'node:os';

const PRIVATE = new BlockList();
PRIVATE.addSubnet('10.0.0.0', 8);
PRIVATE.addSubnet('172.16.0.0', 12);
PRIVATE.addSubnet('192.168.0.0', 16);

/**
 * This computer's addresses on the Wi-Fi or cable network. Only private ones: the app takes plain
 * http from no other, and a demo must not listen on the open internet.
 */
export const lanAddresses = (interfaces = networkInterfaces()) =>
  Object.entries(interfaces)
    // Networks of virtual machines and VPNs, which a phone cannot reach.
    .filter(([name]) => !/^(utun|bridge|docker|br-|veth|vmnet|tun|tap)/.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address)
    .filter((address) => PRIVATE.check(address));
