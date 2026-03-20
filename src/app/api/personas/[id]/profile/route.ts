import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'

// GET - Fetch a public persona profile (for viewing other users' personas)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    console.log('[PROFILE API] Starting request')
    // Profile viewing is public - no authentication required
    const { id } = await params
    console.log('[PROFILE API] Looking for persona:', id)
    
    const persona = await db.persona.findUnique({
      where: { id },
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
    
    console.log('[PROFILE API] Persona found:', persona?.id, persona?.name)
    
    if (!persona) {
      console.log('[PROFILE API] Persona not found')
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      )
    }
    
    // Parse JSON fields and map to PersonaProfile interface
    const parsedPersona = {
      id: persona.id,
      name: persona.name,
      avatarUrl: persona.avatarUrl,
      bio: persona.description, // Map description to bio
      username: persona.user.username,
      isOnline: persona.isOnline,
      archetype: persona.archetype,
      gender: persona.gender,
      age: persona.age,
      tags: persona.tags ? JSON.parse(persona.tags) : [],
      personalityDescription: persona.personalityDescription,
      personalitySpectrums: persona.personalitySpectrums ? JSON.parse(persona.personalitySpectrums) : null,
      strengths: persona.strengths ? JSON.parse(persona.strengths) : [],
      flaws: persona.flaws ? JSON.parse(persona.flaws) : [],
      values: persona.values ? JSON.parse(persona.values) : [],
      fears: persona.fears ? JSON.parse(persona.fears) : [],
      species: persona.species,
      likes: persona.likes ? JSON.parse(persona.likes) : [],
      dislikes: persona.dislikes ? JSON.parse(persona.dislikes) : [],
      hobbies: persona.hobbies ? JSON.parse(persona.hobbies) : [],
      skills: persona.skills ? JSON.parse(persona.skills) : [],
      languages: persona.languages ? JSON.parse(persona.languages) : [],
      habits: persona.habits ? JSON.parse(persona.habits) : [],
      speechPatterns: persona.speechPatterns ? JSON.parse(persona.speechPatterns) : [],
      backstory: persona.backstory,
      appearance: persona.appearance,
      mbtiType: persona.mbtiType,
      connections: persona.connections.map(conn => ({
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
    console.error('Fetch persona profile error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}
