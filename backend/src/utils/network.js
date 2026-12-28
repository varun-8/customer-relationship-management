const os = require('os');

// Adapters that are never the showroom Wi-Fi/LAN a phone can reach (VPNs, VMs, containers, Bluetooth…)
const VIRTUAL_NAME = /virtual|vethernet|loopback|wsl|vmware|vmnet|virtualbox|vbox|hyper-v|docker|podman|vpn|tap-|tun\d|tailscale|zerotier|hamachi|bluetooth|npcap|pseudo/i;
const WIFI_OR_LAN_NAME = /wi-?fi|wireless|wlan|ethernet|\blan\b/i;
const isPrivateLan = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const isLinkLocal = (ip) => ip.startsWith('169.254.'); // "no DHCP" fallback addresses: useless for phones

/** This PC's IPv4 addresses, the one a phone is most likely to reach first. */
const listLanInterfaces = (interfaces) => {
  if (interfaces === undefined) {
    try {
      interfaces = os.networkInterfaces();
    } catch {
      return []; // No adapter access: keep localhost health and manual pairing usable.
    }
  }
  const found = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const iface of list || []) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      const isVirtual = VIRTUAL_NAME.test(name) || isLinkLocal(iface.address);
      let score = 0;
      if (!isVirtual) score += 10;
      if (isPrivateLan(iface.address)) score += 5;
      if (WIFI_OR_LAN_NAME.test(name)) score += 3;
      found.push({ name, ip: iface.address, mac: iface.mac, isVirtual, score });
    }
  }
  return found.sort((a, b) => b.score - a.score);
};

/** Server addresses worth handing to a phone: real local-network adapters only. */
const lanApiUrls = (port, interfaces) =>
  [...new Set(listLanInterfaces(interfaces).filter((i) => !i.isVirtual && isPrivateLan(i.ip)).map((i) => `http://${i.ip}:${port}/api`))].slice(0, 6);

module.exports = { listLanInterfaces, lanApiUrls };
