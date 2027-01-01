// Saving files: a normal download on computers, the share sheet on phones (web views can't download).
import { Capacitor } from '@capacitor/core'
import { say } from '../state'

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim() || 'RitPiano'
export async function saveFile(b: Blob, name: string) {
  if (Capacitor.isNativePlatform()) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]), size = 3 * 262144
      let uri = ''
      // Written in pieces: one huge base64 string can exhaust a phone's memory.
      for (let o = 0; o === 0 || o < b.size; o += size) {
        const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b.slice(o, o + size)) })
        if (o === 0) uri = (await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })).uri; else await Filesystem.appendFile({ path: name, data, directory: Directory.Cache })
      }
      await Share.share({ title: name, files: [uri] })
    } catch (e) { if (!/cancel/i.test(String((e as Error).message))) say('The file couldn’t be saved on this device.') }
    return
  }
  const u = URL.createObjectURL(b), a = document.createElement('a')
  a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000)
}
