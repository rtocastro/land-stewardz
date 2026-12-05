import { useLayoutEffect, useRef } from 'react'

const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex], [contenteditable="true"]'

export default function useAccessibleDialog({ onClose, canClose = true, enabled = true }) {
    const dialogRef = useRef(null)
    const latest = useRef({ onClose, canClose })

    useLayoutEffect(() => {
        latest.current = { onClose, canClose }
    }, [onClose, canClose])

    useLayoutEffect(() => {
        const dialog = dialogRef.current
        if (!enabled || !dialog) return
        const previous = document.activeElement
        const background = []
        // Disable sibling branches without disabling the dialog's ancestors.
        for (let node = dialog; node && node !== document.body; node = node.parentElement) {
            if (!node.parentElement) break
            for (const sibling of node.parentElement.children) {
                if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
                    sibling.inert = true
                    background.push(sibling)
                }
            }
        }
        const oldOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const tabbable = () => [...dialog.querySelectorAll(selector)].filter(el =>
            el.tabIndex >= 0 && !el.matches(':disabled') &&
            !el.closest('[inert]') && el.getClientRects().length > 0 &&
            getComputedStyle(el).visibility === 'visible'
        )
        const focusInside = () => {
            const items = tabbable()
            const target = items.find(el => el.hasAttribute('data-dialog-initial-focus')) || items[0] || dialog
            target.focus({ preventScroll: true })
        }
        function handleKey(event) {
            if (event.defaultPrevented || event.isComposing) return
            if (event.key === 'Escape') {
                event.preventDefault()
                if (latest.current.canClose) latest.current.onClose()
                return
            }
            if (event.key !== 'Tab') return
            const items = tabbable()
            const first = items[0]
            const last = items[items.length - 1]
            const active = document.activeElement
            if (!first) {
                event.preventDefault()
                dialog.focus()
            } else if (!items.includes(active) || (event.shiftKey ? active === first : active === last)) {
                event.preventDefault()
                ;(event.shiftKey ? last : first).focus()
            }
        }
        function handleFocus(event) {
            if (!dialog.contains(event.target)) focusInside()
        }
        focusInside()
        document.addEventListener('keydown', handleKey)
        document.addEventListener('focusin', handleFocus)
        return () => {
            document.removeEventListener('keydown', handleKey)
            document.removeEventListener('focusin', handleFocus)
            background.forEach(el => { el.inert = false })
            document.body.style.overflow = oldOverflow
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
        }
    }, [enabled])

    return dialogRef
}
