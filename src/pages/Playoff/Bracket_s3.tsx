import SeasonPlayoffBracket, { type SeasonPlayoffData } from "../../components/bracket/SeasonPlayoffBracket"

export type BracketData3 = SeasonPlayoffData

export default function BracketS3({ data }: { data: BracketData3 }) {
  return <SeasonPlayoffBracket data={data} season={3} />
}
