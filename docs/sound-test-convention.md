# Arcade sound test convention
Every newly introduced arcade sound effect must have a repeatable preview in the hidden Space Invader Test Lab, using the same playback implementation as production. Never place sound demos in the robot Developer Control Room. Previews must not mutate player state, submit scores, or send notifications.
