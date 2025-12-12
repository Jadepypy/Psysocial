import pandas as pd
import json

# 1. LOAD THE FILE
# Replace 'players.csv' with the name of your downloaded file
file_name = 'player.csv'
df = pd.read_csv(file_name)

cleaned_rows = []


# Helper to safely parse JSON
def parse_json_col(value):
    if pd.isna(value): return {}
    try:
        return json.loads(value)
    except:
        return {}


# 2. PROCESS EACH PARTICIPANT
for index, row in df.iterrows():
    # Parse the raw JSON strings
    survey_raw = parse_json_col(row.get('exitSurvey'))
    quiz_raw = parse_json_col(row.get('quizAnswers'))

    # Skip empty rows (optional)
    if not survey_raw and not quiz_raw:
        continue

    # Create a clean row with ID
    clean_row = {
        'Participant_ID': row.get('participantIdentifier', 'Unknown'),
    }

    # --- PART A: EXTRACT QUIZ ANSWERS ---
    # We look for keys "1", "2", "3", etc.
    for q_num in range(1, 7):
        clean_row[f'Quiz_Q{q_num}'] = quiz_raw.get(str(q_num), "")

    # --- PART B: EXTRACT SURVEY RESULTS ---
    # 1. Flatten the Ratings (part1_ratings)
    ratings = survey_raw.get('part1_ratings', {})
    if isinstance(ratings, dict):
        # The keys are "0", "1", "2"... up to "6"
        for r_key, r_val in ratings.items():
            clean_row[f'Survey_Rating_Q{r_key}'] = r_val

    # 2. Mental Effort
    clean_row['Mental_Effort'] = survey_raw.get('part2_mentalEffort', "")

    # 3. Comments
    clean_row['Comments'] = survey_raw.get('part3_comments', "")

    cleaned_rows.append(clean_row)

# 3. SAVE TO CSV
clean_df = pd.DataFrame(cleaned_rows)

# Optional: Sort columns nicely so ID is first, then Quiz, then Survey
clean_df.to_csv('cleaned_results_only.csv', index=False)

# print(f"Done! Extracted {len(clean_df)} rows.")
# print("Saved to: cleaned_results_only.csv")
# print("\n--- Preview ---")
# print(clean_df.head().to_string())