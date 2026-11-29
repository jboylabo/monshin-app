import { AdminCreateUserCommand, CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider"
import { AccountExistsError, type AccountDirectory } from "./accountDirectory"

export function createCognitoAccountDirectory(
    userPoolId: string,
    client = new CognitoIdentityProviderClient({}),
): AccountDirectory {
    return {
        async createAccount(email, sendInvitation) {
            try {
                const { User } = await client.send(
                    new AdminCreateUserCommand({
                        UserPoolId: userPoolId,
                        Username: email,
                        UserAttributes: [
                            { Name: "email", Value: email },
                            { Name: "email_verified", Value: "true" },
                        ],
                        ...(sendInvitation ? { DesiredDeliveryMediums: ["EMAIL"] } : { MessageAction: "SUPPRESS" }),
                    }),
                )
                const sub = User?.Attributes?.find((attribute) => attribute.Name === "sub")?.Value
                if (!sub) throw new Error("sub がありません")
                return sub
            } catch (error) {
                if ((error as Error).name === "UsernameExistsException") throw new AccountExistsError()
                throw error
            }
        },
    }
}
