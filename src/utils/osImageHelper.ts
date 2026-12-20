/**
 * OS Image Helper - 根据字符串匹配返回操作系统图像路径
 */

import { getApiAssetUrl } from '@/utils/api'

// 操作系统匹配配置
interface OSConfig {
  name: string
  image: string
  keywords: string[]
}

const OS_NAME_SPLIT_REGEX = /[\s/]+/
const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g
const ASCII_LETTER_REGEX = /[a-z]/i

function escapeRegex(value: string): string {
  return value.replace(REGEX_SPECIAL_CHARS, '\\$&')
}

function createKeywordMatcher(keyword: string): RegExp {
  const escaped = escapeRegex(keyword)
  const startsWithLetter = ASCII_LETTER_REGEX.test(keyword[0] ?? '')
  const endsWithLetter = ASCII_LETTER_REGEX.test(keyword.at(-1) ?? '')
  const prefix = startsWithLetter ? '(?:^|[^a-z])' : ''
  const suffix = endsWithLetter ? '(?:$|[^a-z])' : ''
  return new RegExp(`${prefix}${escaped}${suffix}`)
}

// 操作系统匹配组
const osConfigs: OSConfig[] = [
  {
    name: 'AlmaLinux',
    image: 'os-icons/os-alma.svg',
    keywords: ['alma', 'almalinux'],
  },
  {
    name: 'Alpine Linux',
    image: 'os-icons/os-alpine.webp',
    keywords: ['alpine', 'alpine linux'],
  },
  {
    name: 'Armbian',
    image: 'os-icons/os-armbian.png',
    keywords: ['armbox', 'armbian'],
  },
  {
    name: 'CentOS',
    image: 'os-icons/os-centos.svg',
    keywords: ['centos', 'cent os'],
  },
  {
    name: 'Debian',
    image: 'os-icons/os-debian.svg',
    keywords: ['debian', 'debian gnu/linux', 'deb'],
  },
  {
    name: 'Ubuntu',
    image: 'os-icons/os-ubuntu.svg',
    keywords: ['ubuntu', 'elementary'],
  },
  {
    name: 'Windows',
    image: 'os-icons/os-windows.svg',
    keywords: [
      'windows',
      'win32',
      'win64',
      'win10',
      'win11',
      'win server',
      'microsoft',
    ],
  },
  {
    name: 'Arch Linux',
    image: 'os-icons/os-arch.svg',
    keywords: ['arch', 'archlinux', 'arch linux'],
  },
  {
    name: 'Kali Linux',
    image: 'os-icons/os-kail.svg',
    keywords: ['kail', 'kali', 'kali linux'],
  },
  {
    name: 'iStoreOS',
    image: 'os-icons/os-istore.png',
    keywords: ['istore', 'istoreos', 'istore os'],
  },
  {
    name: 'OpenWrt',
    image: 'os-icons/os-openwrt.svg',
    keywords: [
      'openwrt',
      'open wrt',
      'open-wrt',
      'qwrt',
      'kwrt',
    ],
  },
  {
    name: 'ImmortalWrt',
    image: 'os-icons/os-openwrt.svg',
    keywords: ['immortalwrt', 'immortal', 'emmortal'],
  },
  {
    name: 'NixOS',
    image: 'os-icons/os-nix.svg',
    keywords: ['nixos', 'nix os', 'nix'],
  },
  {
    name: 'Rocky Linux',
    image: 'os-icons/os-rocky.svg',
    keywords: ['rocky', 'rocky linux'],
  },
  {
    name: 'Fedora',
    image: 'os-icons/os-fedora.svg',
    keywords: ['fedora'],
  },
  {
    name: 'openSUSE',
    image: 'os-icons/os-openSUSE.svg',
    keywords: ['opensuse', 'open suse', 'suse'],
  },
  {
    name: 'Gentoo',
    image: 'os-icons/os-gentoo.svg',
    keywords: ['gentoo'],
  },
  {
    name: 'Red Hat',
    image: 'os-icons/os-redhat.svg',
    keywords: ['redhat', 'rhel', 'red hat'],
  },
  {
    name: 'Linux Mint',
    image: 'os-icons/os-mint.svg',
    keywords: ['mint', 'linux mint'],
  },
  {
    name: 'Manjaro',
    image: 'os-icons/os-manjaro-.svg',
    keywords: ['manjaro'],
  },
  {
    name: 'Synology DSM',
    image: 'os-icons/os-synology.ico',
    keywords: ['synology', 'dsm', 'synology dsm'],
  },
  {
    name: 'Proxmox VE',
    image: 'os-icons/os-proxmox.ico',
    keywords: ['proxmox', 'proxmox ve', 'pve'],
  },
  {
    name: 'macOS',
    image: 'os-icons/os-macos.svg',
    keywords: ['macos', 'mac os', 'darwin', 'os x'],
  },
  {
    name: 'Alibaba Cloud Linux',
    image: 'os-icons/os-alibaba.svg',
    keywords: [
      'alibaba',
      'aliyun',
      'alinux',
      'anolis',
      'openanolis',
      '阿里',
      '龙蜥',
    ],
  },
  {
    name: 'OpenCloudOS',
    image: 'os-icons/os-opencloud.svg',
    keywords: ['opencloud', 'opencloudos', 'opencloud os'],
  },
  {
    name: 'Oracle Linux',
    image: 'os-icons/os-oracle.svg',
    keywords: ['oracle', 'oracle linux'],
  },
]

// 默认配置
const defaultOSConfig: OSConfig = {
  name: 'Unknown',
  image: 'os-icons/os-unknown.svg',
  keywords: ['unknown'],
}

const compiledOSConfigs = osConfigs.map(config => ({
  config,
  matchers: config.keywords.map(createKeywordMatcher),
}))

/**
 * 根据输入字符串查找匹配的操作系统配置
 * @param osString - 操作系统相关的字符串
 * @returns 匹配的操作系统配置，如果没有匹配则返回默认配置
 */
function findOSConfig(osString: string): OSConfig {
  if (!osString) {
    return defaultOSConfig
  }

  const normalizedInput = osString.toLowerCase().trim()

  // 遍历匹配配置（带词边界，避免 aarch64 误命中 arch 或 debug 误命中 deb）
  for (const { config, matchers } of compiledOSConfigs) {
    if (matchers.some(matcher => matcher.test(normalizedInput))) {
      return config
    }
  }

  // 如果没有匹配到，返回默认配置
  return defaultOSConfig
}

/** 深色模式下统一为系统图标提供柔和微光提亮，保证各发行版图标在深色玻璃表面视觉一致且清晰 */
export const OS_ICON_DARK_CLASS = 'dark:brightness-135 dark:saturate-120 dark:drop-shadow-[0_0_2.5px_rgba(255,255,255,0.45)]'

/**
 * 根据输入字符串匹配返回操作系统图像路径
 * @param osString - 操作系统相关的字符串
 * @returns 匹配的操作系统图像路径，如果没有匹配则返回默认图像
 */
export function getOSImage(osString: string): string {
  return getApiAssetUrl(findOSConfig(osString).image)
}

/**
 * 根据输入字符串匹配返回操作系统名称
 * @param osString - 操作系统相关的字符串
 * @returns 匹配的操作系统名称
 */
export function getOSName(osString: string): string {
  const config = findOSConfig(osString)

  // 如果匹配到具体的操作系统，返回其名称
  if (config !== defaultOSConfig) {
    return config.name
  }

  // 如果没有匹配到，从输入字符串中提取名称
  if (!osString) {
    return 'Unknown'
  }

  // 使用空格或斜杠分割，取第一个部分
  const parts = osString.trim().split(OS_NAME_SPLIT_REGEX)
  return parts[0] || 'Unknown'
}
