import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'

// GET - Get a user's active persona for profile viewing
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const user = await getSession()
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    const { userId } = await params
    
    // Get the user's active persona (or most recently used persona)
    const persona = await db.persona.findFirst({
      where: { 
        userId,
        isActive: true 
      },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        description: true,
        archetype: true,
        gender: true,
        age: true,
        tags: true,
        personalityDescription: true,
        personalitySpectrums: true,
        strengths: true,
        flaws: true,
        values: true,
        fears: true,
        species: true,
        likes: true,
        dislikes: true,
        hobbies: true,
        skills: true,
        languages: true,
        habits: true,
        speechPatterns: true,
        backstory: true,
        appearance: true,
        mbtiType: true,
        isOnline: true,
        user: {
          select: { 
            username: true,
            nameColor: true
          }
        },
        connections: {
          select: {
            id: true,
            characterName: true,
            relationshipType: true,
            specificRole: true,
            characterAge: true,
            description: true
          },
          orderBy: { createdAt: 'asc' }
        }
      }
    })
    
    // If no active persona, get the most recent persona
    const activePersona = persona || await db.persona.findFirst({
      where: { userId },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        description: true,
        archetype: true,
        gender: true,
        age: true,
        tags: true,
        personalityDescription: true,
        personalitySpectrums: true,
        strengths: true,
        flaws: true,
        values: true,
        fears: true,
        species: true,
        likes: true,
        dislikes: true,
        hobbies: true,
        skills: true,
        languages: true,
        habits: true,
        speechPatterns: true,
        backstory: true,
        appearance: true,
        mbtiType: true,
        isOnline: true,
        user: {
          select: { 
            username: true,
            nameColor: true
          }
        },
        connections: {
          select: {
            id: true,
            characterName: true,
            relationshipType: true,
            specificRole: true,
            characterAge: true,
            description: true
          },
          orderBy: { createdAt: 'asc' }
        }
      },
      orderBy: { updatedAt: 'desc' }
    })
    
    if (!activePersona) {
      return NextResponse.json({ error: 'No persona found for this user' }, { status: 404 })
    }
    
    // Parse JSON fields
    const parsedPersona = {
      id: activePersona.id,
      name: activePersona.name,
      avatarUrl: activePersona.avatarUrl,
      bio: activePersona.description,
      username: activePersona.user.username,
      isOnline: activePersona.isOnline,
      archetype: activePersona.archetype,
      gender: activePersona.gender,
      age: activePersona.age,
      tags: activePersona.tags ? JSON.parse(activePersona.tags) : [],
      personalityDescription: activePersona.personalityDescription,
      personalitySpectrums: activePersona.personalitySpectrums ? JSON.parse(activePersona.personalitySpectrums) : null,
      strengths: activePersona.strengths ? JSON.parse(activePersona.strengths) : [],
      flaws: activePersona.flaws ? JSON.parse(activePersona.flaws) : [],
      values: activePersona.values ? JSON.parse(activePersona.values) : [],
      fears: activePersona.fears ? JSON.parse(activePersona.fears) : [],
      species: activePersona.species,
      likes: activePersona.likes ? JSON.parse(activePersona.likes) : [],
      dislikes: activePersona.dislikes ? JSON.parse(activePersona.dislikes) : [],
      hobbies: activePersona.hobbies ? JSON.parse(activePersona.hobbies) : [],
      skills: activePersona.skills ? JSON.parse(activePersona.skills) : [],
      languages: activePersona.languages ? JSON.parse(activePersona.languages) : [],
      habits: activePersona.habits ? JSON.parse(activePersona.habits) : [],
      speechPatterns: activePersona.speechPatterns ? JSON.parse(activePersona.speechPatterns) : [],
      backstory: activePersona.backstory,
      appearance: activePersona.appearance,
      mbtiType: activePersona.mbtiType,
      connections: activePersona.connections.map(conn => ({
        id: conn.id,
        characterName: conn.characterName,
        relationshipType: conn.relationshipType,
        specificRole: conn.specificRole,
        characterAge: conn.characterAge,
        description: conn.description
      }))
    }
    
    return NextResponse.json({ 
      success: true,
      persona: parsedPersona 
    })
    
  } catch (error) {
    console.error('Fetch user persona error:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}