import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('renders children', () => {
    render(<EmptyState>No items found.</EmptyState>)
    expect(screen.getByText('No items found.')).toBeInTheDocument()
  })

  it('applies custom className', () => {
    render(<EmptyState className="custom-class">Empty</EmptyState>)
    const el = screen.getByText('Empty')
    expect(el.className).toContain('custom-class')
    expect(el.className).toContain('border-dashed')
  })
})
