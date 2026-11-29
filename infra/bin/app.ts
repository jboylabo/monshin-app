import { App } from "aws-cdk-lib"
import { MonshinStack } from "../lib/monshin-stack"

new MonshinStack(new App(), "MonshinDevStack", { env: { region: "ap-northeast-1" } })
