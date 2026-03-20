import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'

// PATCH - Update a channel
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; channelId: string }> }
) {
  try {
    const user = await getSession()
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    const { id, channelId } = await params
    const body = await request.json()
    const { name, categoryId, topic } = body
    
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
      return NextResponse.json({ error: 'Not authorized to manage channels' }, { status: 403 })
    }
    
    // Verify channel exists
    const existingChannel = await db.storylineChannel.findFirst({
      where: { id: channelId, storylineId: id }
    })
    
    if (!existingChannel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }
    
    const updateData: Record<string, unknown> = {}
    
    if (name !== undefined) {
      if (!name.trim()) {
        return NextResponse.json({ error: 'Channel name is required' }, { status: 400 })
      }
      updateData.name = name.trim().toLowerCase().replace(/\s+/g, '-')
    }
    if (categoryId !== undefined) updateData.categoryId = categoryId || null
    if (topic !== undefined) updateData.topic = topic?.trim() || null
    
    const channel = await db.storylineChannel.update({
      where: { id: channelId },
      data: updateData
    })
    
    return NextResponse.json({ success: true, channel })
    
  } catch (error) {
    console.error('Update channel error:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

// DELETE - Delete a channel
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; channelId: string }> }
) {
  try {
    const user = await getSession()
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    const { id, channelId } = await params
    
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
      return NextResponse.json({ error: 'Not authorized to manage channels' }, { status: 403 })
    }
    
    // Verify channel exists
    const existingChannel = await db.storylineChannel.findFirst({
      where: { id: channelId, storylineId: id }
    })
    
    if (!existingChannel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }
    
    await db.storylineChannel.delete({
      where: { id: channelId }
    })
    
    return NextResponse.json({ success: true })
    
  } catch (error) {
    console.error('Delete channel error:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
