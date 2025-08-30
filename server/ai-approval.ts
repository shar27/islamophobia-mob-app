import Anthropic from '@anthropic-ai/sdk';
import type { Incident } from '@shared/schema';

/*
The newest Anthropic model is "claude-sonnet-4-20250514", not "claude-3-7-sonnet-20250219", "claude-3-5-sonnet-20241022" nor "claude-3-sonnet-20240229". 
If the user doesn't specify a model, always prefer using "claude-sonnet-4-20250514" as it is the latest model. However, if the user has already selected "claude-3-7-sonnet-20250219", keep that selection unless they explicitly request a change.
*/

const DEFAULT_MODEL_STR = "claude-sonnet-4-20250514";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

interface ValidationResult {
  shouldAutoApprove: boolean;
  confidence: number;
  reasoning: string;
  flaggedReasons?: string[];
}

export async function validateIncidentForAutoApproval(incident: Incident): Promise<ValidationResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('[AI-APPROVAL] No API key configured, flagging for manual review');
    return {
      shouldAutoApprove: false,
      confidence: 0,
      reasoning: "AI validation unavailable - manual review required",
      flaggedReasons: ["No AI validation available"]
    };
  }

  try {
    const analysisPrompt = `
You are an expert content moderator for Islamophobia UK incident tracking system. Analyze this incident report to determine if it should be automatically approved or flagged for manual admin review.

INCIDENT DATA:
Title: ${incident.title}
Description: ${incident.description}
Location: ${incident.location}
Type: ${incident.incidentType}
Severity: ${incident.severity}
Date: ${incident.incidentDate}

APPROVAL CRITERIA:
AUTO-APPROVE if ALL conditions are met:
1. Description is coherent, detailed, and factual
2. Content specifically describes Islamophobic behavior, discrimination, or hate crime
3. Location is plausible and within UK/Ireland
4. Severity matches the described incident
5. No obvious signs of spam, trolling, or false information
6. Language is appropriate and professional
7. Details are consistent and believable

FLAG FOR MANUAL REVIEW if ANY of these issues:
- Incoherent, nonsensical, or gibberish description
- Vague or extremely brief descriptions lacking detail
- Suspicious patterns suggesting automation or spam
- Content that doesn't clearly describe Islamophobia
- Inconsistent details or impossible scenarios
- Inappropriate language or hate speech
- Potential false reports or hoaxes
- Missing critical information

Respond in JSON format with:
{
  "shouldAutoApprove": boolean,
  "confidence": number (0-1),
  "reasoning": "brief explanation",
  "flaggedReasons": ["list of specific issues if flagged"]
}
`;

    const response = await anthropic.messages.create({
      model: DEFAULT_MODEL_STR,
      max_tokens: 1000,
      messages: [
        { role: 'user', content: analysisPrompt }
      ],
    });

    const responseText = response.content.find(block => block.type === 'text')?.text || '';
    
    // Clean up the response text to extract just the JSON
    let jsonText = responseText.trim();
    
    // Remove markdown code blocks if present
    if (jsonText.startsWith('```json') || jsonText.startsWith('```')) {
      jsonText = jsonText.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    }
    
    // Remove any additional backticks or markdown formatting
    jsonText = jsonText.replace(/^`+|`+$/g, '').trim();
    
    const result = JSON.parse(jsonText);
    
    // Additional safety checks
    if (result.confidence < 0.7) {
      result.shouldAutoApprove = false;
      result.flaggedReasons = [...(result.flaggedReasons || []), "Low confidence score"];
    }

    // Check for minimum description length
    if (incident.description.length < 20) {
      result.shouldAutoApprove = false;
      result.flaggedReasons = [...(result.flaggedReasons || []), "Description too short"];
    }

    // Check for suspicious patterns
    const suspiciousPatterns = [
      /test/i,
      /lorem ipsum/i,
      /fake/i,
      /asdf/i,
      /qwerty/i,
      /^\s*$/, // Empty or whitespace only
    ];

    if (suspiciousPatterns.some(pattern => pattern.test(incident.description))) {
      result.shouldAutoApprove = false;
      result.flaggedReasons = [...(result.flaggedReasons || []), "Suspicious content patterns"];
    }

    console.log(`[AI-APPROVAL] Incident ${incident.id}: ${result.shouldAutoApprove ? 'AUTO-APPROVED' : 'FLAGGED'} (confidence: ${result.confidence})`);
    
    return result;

  } catch (error) {
    console.error('[AI-APPROVAL] Error validating incident:', error);
    return {
      shouldAutoApprove: false,
      confidence: 0,
      reasoning: "AI validation failed - manual review required",
      flaggedReasons: ["AI analysis error"]
    };
  }
}

export async function processNewIncidentApproval(incident: Incident): Promise<{ 
  approved: boolean; 
  reasoning: string; 
  needsManualReview: boolean;
}> {
  const validation = await validateIncidentForAutoApproval(incident);
  
  if (validation.shouldAutoApprove && validation.confidence >= 0.8) {
    console.log(`[AI-APPROVAL] Auto-approving incident: ${incident.title}`);
    return {
      approved: true,
      reasoning: `Auto-approved: ${validation.reasoning}`,
      needsManualReview: false
    };
  } else {
    console.log(`[AI-APPROVAL] Flagging for manual review: ${incident.title} - ${validation.reasoning}`);
    return {
      approved: false,
      reasoning: `Flagged for review: ${validation.reasoning}${validation.flaggedReasons ? ` (${validation.flaggedReasons.join(', ')})` : ''}`,
      needsManualReview: true
    };
  }
}