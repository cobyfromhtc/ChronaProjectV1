import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'

// PATCH - Update a category
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; categoryId: string }> }
) {
  try {
    const user = await getSession()
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    const { id, categoryId } = await params
    const body = await request.json()
    const { name } = body
    
    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }
    
    // Check permissions - include customRole relation
    const membership = await db.storylineMember.findFirst({
      where: { storylineId: id, userId: user.id },
      include: { customRole: true }
    })
    
    if (!membership) {
      return NextResponse.json({ error: 'Not a member' }, { status: 403 })
    }
    
    const canManageChannels = membership.role === 'owner' || 
      membership.role === 'admin' ||
      membership.customRole?.canManageChannels === true
    
    if (!canManageChannels) {
      return NextResponse.json({ error: 'Not authorized to manage categories' }, { status: 403 })
    }
    
    // Verify category exists
    const existingCategory = await db.storylineCategory.findFirst({
      where: { id: categoryId, storylineId: id }
    })
    
    if (!existingCategory) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 })
    }
    
    const category = await db.storylineCategory.update({
      where: { id: categoryId },
      data: { name: name.trim() }
    })
    
    return NextResponse.json({ success: true, category })
    
  } catch (error) {
    console.error('Update category error:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

// DELETE - Delete a category
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; categoryId: string }> }
) {
  try {
    const user = await getSession()
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    const { id, categoryId } = await params
    
    // Check permissions - include customRole relation
    const membership = await db.storylineMember.findFirst({
      where: { storylineId: id, userId: user.id },
      include: { customRole: true }
    })
    
    if (!membership) {
      return NextResponse.json({ error: 'Not a member' }, { status: 403 })
    }
    
    const canManageChannels = membership.role === 'owner' || 
      membership.role === 'admin' ||
      membership.customRole?.canManageChannels === true
    
    if (!canManageChannels) {
      return NextResponse.json({ error: 'Not authorized to manage categories' }, { status: 403 })
    }
    
    // Verify category exists
    const existingCategory = await db.storylineCategory.findFirst({
      where: { id: categoryId, storylineId: id }
    })
    
    if (!existingCategory) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 })
    }
    
    // Delete the category (channels will be uncategorized)
    await db.storylineChannel.updateMany({
      where: { categoryId },
      data: { categoryId: null }
    })
    
    await db.storylineCategory.delete({
      where: { id: categoryId }
    })
    
    return NextResponse.json({ success: true })
    
  } catch (error) {
    console.error('Delete category error:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}