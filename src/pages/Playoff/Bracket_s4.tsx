import SeasonPlayoffBracket, { type SeasonPlayoffData } from "../../components/bracket/SeasonPlayoffBracket"

export type BracketData4 = SeasonPlayoffData

export default function BracketS4({ data }: { data: BracketData4 }) {
  return <SeasonPlayoffBracket data={data} season={4} />
}
