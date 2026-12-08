// Contact links for an APPROVED claim only (Section 12). Never use these anywhere else.
import type { Contact } from '@/types/api'

export function whatsappUrl(contact: Contact, itemTitle: string): string {
  const text = encodeURIComponent(
    `Hi ${contact.full_name}, I'm contacting you from IFoundU about "${itemTitle}".`,
  )
  return `https://wa.me/${contact.phone_whatsapp}?text=${text}`
}

export function mailtoUrl(contact: Contact, itemTitle: string): string {
  const subject = encodeURIComponent(`IFoundU: ${itemTitle}`)
  return `mailto:${contact.email}?subject=${subject}`
}
