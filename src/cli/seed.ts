import { defaultProfileInput } from "../lib/default-profile";
import { upsertProfile } from "../lib/repository";

const profile = upsertProfile(defaultProfileInput());
console.log(JSON.stringify(profile, null, 2));
