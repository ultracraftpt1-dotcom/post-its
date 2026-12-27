import { useEffect, useState } from 'react'
import type { NoteImage } from './model'
import { loadImage, saveImage } from './storage'

/** Chega para ver bem com zoom e ocupa cerca de 100 a 300 KB. */
const MAX_SIDE = 1200
const QUALITY = 0.8

const cache = new Map<string, string>()

async function shrink(file: File): Promise<{ data: string; width: number; height: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    // O JPEG não tem transparência; sem isto, ficava preta.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    context.drawImage(img, 0, 0, width, height)
    return { data: canvas.toDataURL('image/jpeg', QUALITY), width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Reduz e guarda a imagem; na nota fica só a referência. */
export async function storeImage(file: File): Promise<NoteImage> {
  const { data, width, height } = await shrink(file).catch(() => {
    throw new Error('Não foi possível abrir esta imagem.')
  })
  const id = crypto.randomUUID()
  await saveImage(id, data).catch(() => {
    throw new Error('Não foi possível guardar a imagem. O telemóvel pode estar sem espaço.')
  })
  cache.set(id, data)
  return { id, width, height }
}

export async function getImage(id: string): Promise<string | undefined> {
  const data = cache.get(id) ?? (await loadImage(id))
  if (data) cache.set(id, data)
  return data
}

export function useImage(id: string): string | undefined {
  const [data, setData] = useState(() => cache.get(id))
  useEffect(() => {
    let current = true
    getImage(id).then((d) => current && setData(d), () => {})
    return () => {
      current = false
    }
  }, [id])
  return data
}
