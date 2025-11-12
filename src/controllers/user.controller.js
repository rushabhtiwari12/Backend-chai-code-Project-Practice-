import { asyncHandler } from "../utils/asyncHandler.js";
import {ApiError} from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {User} from "../models/user.model.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import fs from "fs";
import jwt from "jsonwebtoken";


const generateAcessAndRefreshToken = async(userId) => {
     try{
       const user =  await User.findById(userId)
        const accessToken = user.generateAccessToken()
        const refreshToken = user.generateRefreshToken()

        user.refreshToken = refreshToken
        await user.save({validateBeforeSave: false});

        return {accessToken, refreshToken}
     }catch(error){
        throw new ApiError(500, "Something went wrong while generating refresh and access token")
     }
}



const registerUser = asyncHandler( async(req, res)=>{
    // res.status(200).json({message:"Chai or Code"})

    // Breaking Down the logic for User registeration
    // Get user details from frontend
    // Validation - not empty
    // Check if user already exists: username, email
    // check for images, check for avatar
    // upload them to cloudinary, avatar
    // create user object - create entry in db
    // remove password and refresh token field from response
    // check for user creation
    // return response

    const {fullName, email, username, password} = req.body;
    // console.log("email : ", email);

    if(
        [fullName, email, username, password].some((field) => field?.trim() === "")
    ){
        throw new ApiError(400, "All fields are required")
    }

    const existedUser = await User.findOne({
        $or: [{email}, {username}]
    })
    if(existedUser){
        throw new ApiError(409, "User with email or userName already exists")
    }
    const avatarLocalPath = req.files?.avatar[0]?.path;

    let coverImageLocalPath;
    if(req.files && Array.isArray(req.files.coverImage) && req.files.coverImage.length > 0){
        coverImageLocalPath = req.files.coverImage[0].path;
    }

    if(!avatarLocalPath){
        throw new ApiError(400, "Avatar is required")
}

    const avatar= await uploadOnCloudinary(avatarLocalPath)
    const coverImage = await uploadOnCloudinary(coverImageLocalPath);

    if(!avatar){
        throw new ApiError(500, "Avatar field required")
    }

    const user = await User.create({
        fullName,
        avatar: avatar.url,
        coverImage: coverImage?.url || "",
        email,
        password,
        username: username.toLowerCase()
    })
    const createdUser = await User.findById(user._id).select(
        "-password -refreshToken")

    if(!createdUser){
        throw new ApiError(500, "Something went wrong while registering the user")
    }
    return res.status(201).json(
        new ApiResponse(200, createdUser, "User registered Successfully")
    )
}

)


//  LOGIN CODE
// Algorithm to write the Login Controller


    const loginUser = asyncHandler( async(req,res) =>{
         
    //   1 req.body se data intake
    //   2 username or email se login karna
    //   3 find the user 
    //   4 password check
    //   5 acess and refresh token
    //   6 Send Cookie
     const {username, email , password} = req.body;  
     
     if(!username && !email ){
        throw new ApiError(400, "username or email is required")
     }

       const query = [];
        if (email) query.push({ email });
        if (username) query.push({ username });

        const user = await User.findOne({ $or: query });

     if(!user){
        throw new ApiError(404, "User does not exist");
    }
    const isPasswordValid = await user.isPasswordCorrect(password);

    if(!isPasswordValid){
        throw new ApiError(401, "Invalid user credentials")
    }

    const{accessToken, refreshToken} = await generateAcessAndRefreshToken(user._id)

    const loggedInUser = await User.findById(user._id).select("-password -refreshToken")

    const options = {
        httpOnly : true,
        secure : false,
    }

    return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
        new ApiResponse(
            200,
            {
                user:loggedInUser, accessToken, refreshToken
            },
            "User logged in successfully"   
        )
    )

})


// LOGOUT USER
// Algorithm to write the Logout Controller

const logoutUser = asyncHandler( async(req, res)=>{
    // 1. Get refresh token from cookies    
    // 2. Find the user based on refresh token
    // 3. If found, save  user in request 
    // Above three steps are performed in separate middleware file in auth.middleware.js
    // 4.remove refresh token from db
    // 5. Clear cookies
    // 6. Send response

    await User.findByIdAndUpdate(
        req.user._id,  //  frpm user object extracter user id, req.user = user object created in authmiddleware.js
        { $unset: 
            { refreshToken: 1 } 
        },
        {
            new: true  // These return the new user object with updated refresh token field.
        }
    )

    const options = {
        httpOnly : true,
        secure : true,
    }
    return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User logged Out Successfully"))
})


const refreshAccessToken = asyncHandler( async(req, res)=>{
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken

    if(!incomingRefreshToken){
        throw new ApiError(401, "Unauthorized request")
    }

    try {
        const decodedToken = jwt.verify(
            incomingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET
        )
        const user = await User.findById(decodedToken?._id)
    
        if(!user){
            throw new ApiError(401, "Invalid refresh token")
        }
        if(incomingRefreshToken !== user?.refreshToken){
            throw new ApiError(401, "Refresh token is expired or used ")
        }
    
    const options = {
        httpOnly : true,
        secure:  true
    }
    
    const {accessToken, newRefreshToken} = await generateAcessAndRefreshToken(user._id)
    
    return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", newRefreshToken, options)
    .json(
        new ApiResponse(
            200,
            {accessToken, refreshToken:newRefreshToken},
            "Acess token refreshed"
        )
    )
    } catch (error) {
        throw new ApiError(401, error?.message || "Invalid Refresh Token")
    }
})


export { loginUser , registerUser, logoutUser, refreshAccessToken}